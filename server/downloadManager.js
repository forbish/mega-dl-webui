import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { verify } from "megajs";
import * as megaClient from "./megaClient.js";
import { TASK_STATUS, extractSessionId } from "./constants.js";
import { ProgressTracker } from "./progressTracker.js";
import { assertPathSafe, compareNodeNames } from "./utils.js";

export class DownloadManager extends EventEmitter {
  constructor(
    downloadDir,
    { maxConcurrent = 4, retryCount = 12, verifyDownloads = true } = {},
  ) {
    super();
    this.downloadDir = downloadDir;
    this.maxConcurrent = maxConcurrent;
    this.retryCount = retryCount;
    this.verifyDownloads = verifyDownloads;
    this.tasks = new Map();
    this.sessions = new Map();
    this.activePaths = new Set();
    this.activeCount = 0;
    this.paused = false;
    this.queue = [];
  }

  async addUrl(url) {
    return megaClient.loadSharedLink(url);
  }

  async enqueueFiles(fileIds) {
    const taskIds = [];
    try {
      for (const id of fileIds) {
        const megaNode = megaClient.getNodeById(id);
        if (!megaNode) continue;

        const relativePath = megaClient.getNodePath(id);
        await this._enqueueNode(id, megaNode, relativePath, taskIds);
      }
    } finally {
      this._processQueue();
    }
    return taskIds;
  }

  async _enqueueNode(id, megaNode, relativePath, taskIds) {
    const destPath = path.join(this.downloadDir, relativePath, megaNode.name);
    assertPathSafe(this.downloadDir, destPath);

    if (megaNode.directory) {
      fs.mkdirSync(destPath, { recursive: true });

      if (megaNode.children) {
        const sorted = megaNode.children.toSorted(compareNodeNames);
        for (const child of sorted) {
          const childId = megaClient.getIdForNode(child);
          if (childId) {
            await this._enqueueNode(
              childId,
              child,
              path.join(relativePath, megaNode.name),
              taskIds,
            );
          }
        }
      }
      return;
    }

    const existing = this.tasks.get(id);
    if (
      existing &&
      (existing._controller ||
        existing.status === TASK_STATUS.PENDING ||
        existing.status === TASK_STATUS.DOWNLOADING ||
        existing.status === TASK_STATUS.PAUSED ||
        existing.status === TASK_STATUS.VERIFYING)
    ) {
      taskIds.push(id);
      return;
    }

    const task = {
      id,
      name: megaNode.name,
      size: megaNode.size || 0,
      status: TASK_STATUS.PENDING,
      bytesDownloaded: 0,
      speed: 0,
      error: null,
      destPath,
      startedAt: null,
      completedAt: null,
      _stream: null,
      _restartFromZero: existing?._restartFromZero ?? false,
    };

    const sessionId = extractSessionId(id);
    if (!this.sessions.has(sessionId)) this.sessions.set(sessionId, new Set());
    this.sessions.get(sessionId).add(id);

    this.tasks.set(id, task);
    this.queue.push(id);
    taskIds.push(id);
    this.emit("task:update", this._sanitizeTask(task));
  }

  _processQueue() {
    for (
      let index = 0;
      !this.paused &&
      this.activeCount < this.maxConcurrent &&
      index < this.queue.length;
    ) {
      const task = this.tasks.get(this.queue[index]);
      if (!task || task.status !== TASK_STATUS.PENDING) {
        this.queue.splice(index, 1);
        continue;
      }
      const partPath = task.destPath + ".part";
      const ownerPath = partPath + ".owner";
      const paths = [task.destPath, partPath, ownerPath];
      if (task._controller || paths.some((file) => this.activePaths.has(file))) {
        index++;
        continue;
      }
      this.queue.splice(index, 1);
      paths.forEach((file) => this.activePaths.add(file));
      this.activeCount++;
      this._downloadTask(task, partPath, ownerPath).finally(() => {
        paths.forEach((file) => this.activePaths.delete(file));
        this.activeCount--;
        this._processQueue();
      });
    }
  }

  async _downloadTask(task, partPath, ownerPath) {
    const controller = new AbortController();
    const { signal } = controller;
    task._controller = controller;
    task.status = TASK_STATUS.DOWNLOADING;
    task.startedAt = new Date().toISOString();
    this.emit("task:update", this._sanitizeTask(task));

    try {
      const megaNode = megaClient.getNodeById(task.id);
      if (!megaNode) throw new Error("MEGA node not found");
      signal.throwIfAborted();
      const shouldVerify = this.verifyDownloads && megaNode.key?.length === 32;
      const existing = fs.statSync(task.destPath, { throwIfNoEntry: false });
      if (existing) {
        if (!existing.isFile() || existing.size !== task.size) {
          throw new Error(`Destination already exists: ${task.name}`);
        }
        if (this.verifyDownloads) {
          if (!shouldVerify) throw new Error(`Cannot verify existing file: ${task.name}`);
          try {
            await this._verifyTask(task, megaNode, task.destPath, signal);
          } catch (error) {
            throw new Error(`Existing file integrity check failed: ${error.message}`);
          }
        }
        signal.throwIfAborted();
        task.status = TASK_STATUS.SKIPPED;
        task.bytesDownloaded = task.size;
        task.completedAt = new Date().toISOString();
        return;
      }

      fs.mkdirSync(path.dirname(task.destPath), { recursive: true });
      const ownedSize = this._preparePartial(task, megaNode, partPath, ownerPath);
      const partialSize = task._restartFromZero ? undefined : ownedSize;
      if (partialSize !== task.size) {
        let start = partialSize < task.size ? partialSize : 0;
        for (let retries = 0; ; retries++) {
          await this._transferTask(task, megaNode, partPath, start, signal);
          const size = fs.statSync(partPath).size;
          task.bytesDownloaded = size;
          if (size === task.size) break;
          if (
            size > task.size ||
            size < start ||
            (size === start && retries > 0) ||
            retries >= this.retryCount
          ) {
            throw new Error("Downloaded file size does not match MEGA metadata");
          }
          start = size;
        }
      }
      task.bytesDownloaded = task.size;
      if (shouldVerify) await this._verifyTask(task, megaNode, partPath, signal);

      signal.throwIfAborted();
      if (fs.statSync(task.destPath, { throwIfNoEntry: false })) {
        throw new Error(`Destination already exists: ${task.name}`);
      }
      fs.renameSync(partPath, task.destPath);
      try {
        fs.unlinkSync(ownerPath);
      } catch (error) {
        console.warn(
          `Could not remove the partial ownership marker for ${task.name}: ${error.code}`,
        );
      }
      task.status = TASK_STATUS.COMPLETED;
      task.bytesDownloaded = task.size;
      task.completedAt = new Date().toISOString();
      console.log(`Completed: ${task.name}`);
    } catch (err) {
      if (!signal.aborted) {
        task.status = TASK_STATUS.FAILED;
        task.error = err.message;
        if (err.message === "MAC verification failed") {
          task._restartFromZero = true;
          task.error += ". Retry downloads the file from the start.";
        }
        console.error(`Failed: ${task.name} - ${err.message}`);
      }
    } finally {
      task.speed = 0;
      task._stream = null;
      task._tracker = null;
      task._controller = null;
      if (!signal.aborted) this.emit("task:update", this._sanitizeTask(task));
      this._tryCleanSession(task.id);
    }
  }

  _preparePartial(task, megaNode, partPath, ownerPath) {
    if (!megaNode.downloadId || megaNode.key?.length !== 32) {
      throw new Error(`Cannot identify the MEGA source for ${task.name}`);
    }

    const part = fs.lstatSync(partPath, { throwIfNoEntry: false, bigint: true });
    const owner = fs.lstatSync(ownerPath, { throwIfNoEntry: false });
    const fingerprint = (stat) =>
      createHash("sha256")
        .update(
          JSON.stringify([megaNode.downloadId, task.size, `${stat.dev}:${stat.ino}`]),
        )
        .update(megaNode.key)
        .digest("hex");
    if (part) {
      if (!part.isFile() || !owner?.isFile() || owner.size !== 64) {
        throw new Error(`Partial file has an unknown source: ${task.name}`);
      }
      if (fs.readFileSync(ownerPath, "utf8") !== fingerprint(part)) {
        throw new Error(
          `Partial file belongs to a different MEGA file or has been replaced: ${task.name}`,
        );
      }
      return Number(part.size);
    }
    if (owner) {
      throw new Error(`Partial file ownership marker already exists: ${task.name}`);
    }

    // Reserve the data file first so a crash cannot leave a marker that claims unknown bytes.
    const fd = fs.openSync(partPath, "wx");
    try {
      fs.writeFileSync(ownerPath, fingerprint(fs.fstatSync(fd, { bigint: true })), {
        flag: "wx",
      });
    } finally {
      fs.closeSync(fd);
    }
  }

  async _transferTask(task, megaNode, partPath, start, signal) {
    signal.throwIfAborted();
    task.bytesDownloaded = start;
    task.status = this.paused ? TASK_STATUS.PAUSED : TASK_STATUS.DOWNLOADING;
    const tracker = new ProgressTracker();
    tracker.reset(start);
    task._tracker = tracker;
    const { stream } = megaClient.downloadFile(megaNode, {
      start,
      // Check the stored length before verifying the whole file ourselves.
      end: task.size > 1 ? task.size - 1 : undefined,
      handleRetries: (tries, error, callback) => {
        if (signal.aborted || tries >= this.retryCount) return callback(error);
        setTimeout(
          () => callback(signal.aborted ? error : undefined),
          1000 * 2 ** tries,
        ).unref();
      },
    });
    task._stream = stream;
    stream.on("progress", ({ bytesLoaded }) => {
      if (signal.aborted) return;
      task.bytesDownloaded = bytesLoaded + start;
      if (this.paused) return;
      const progress = tracker.update(task.bytesDownloaded);
      if (progress) {
        task.speed = Math.round(progress.speed);
        this.emit("task:update", this._sanitizeTask(task));
      }
    });
    const output = fs.createWriteStream(partPath, { flags: start ? "a" : "w" });
    if (task._restartFromZero) {
      output.once("open", () => {
        task._restartFromZero = false;
      });
    }
    const transfer = pipeline(stream, output, { signal });
    if (this.paused) stream.pause();
    this.emit("task:update", this._sanitizeTask(task));
    await transfer;
    task._stream = null;
  }

  async _verifyTask(task, megaNode, filePath, signal) {
    task.status = TASK_STATUS.VERIFYING;
    task.speed = 0;
    this.emit("task:update", this._sanitizeTask(task));
    signal.throwIfAborted();
    const verifier = verify(megaNode.key);
    await pipeline(fs.createReadStream(filePath), verifier, { signal });
  }

  cancelTask(id) {
    const task = this.tasks.get(id);
    if (!task) return;
    if (
      task.status !== TASK_STATUS.PENDING &&
      task.status !== TASK_STATUS.DOWNLOADING &&
      task.status !== TASK_STATUS.PAUSED &&
      task.status !== TASK_STATUS.VERIFYING
    )
      return;

    task.status = TASK_STATUS.CANCELLED;
    task.speed = 0;
    if (task._controller) task._controller.abort();
    else task._stream?.destroy();
    this.emit("task:update", this._sanitizeTask(task));
    this._tryCleanSession(id);
  }

  cancelAll() {
    for (const id of this.tasks.keys()) {
      this.cancelTask(id);
    }
    this.queue = [];
  }

  _resetTaskForRetry(task) {
    task.status = TASK_STATUS.PENDING;
    task.bytesDownloaded = 0;
    task.error = null;
    task.speed = 0;
    task.completedAt = null;
  }

  retryTask(id) {
    const task = this.tasks.get(id);
    if (!task || task._demo) return;
    if (
      task.status !== TASK_STATUS.FAILED &&
      task.status !== TASK_STATUS.CANCELLED
    )
      return;

    this._resetTaskForRetry(task);
    this.queue.push(id);
    this.emit("task:update", this._sanitizeTask(task));
    this._processQueue();
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    for (const task of this.tasks.values()) {
      if (task.status === TASK_STATUS.DOWNLOADING) {
        if (task._stream) task._stream.pause();
        task.status = TASK_STATUS.PAUSED;
        task.speed = 0;
        this.emit("task:update", this._sanitizeTask(task));
      }
    }
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    for (const task of this.tasks.values()) {
      if (task.status === TASK_STATUS.PAUSED) {
        if (task._stream) task._stream.resume();
        if (task._tracker) task._tracker.reset(task.bytesDownloaded);
        task.status = TASK_STATUS.DOWNLOADING;
        this.emit("task:update", this._sanitizeTask(task));
      }
    }
    this._processQueue();
  }

  retryAllFailed() {
    for (const [id, task] of this.tasks) {
      if (task.status !== TASK_STATUS.FAILED || task._demo) continue;
      this._resetTaskForRetry(task);
      this.queue.push(id);
      this.emit("task:update", this._sanitizeTask(task));
    }
    this._processQueue();
  }

  clearFinished() {
    const clearable = new Set([
      TASK_STATUS.COMPLETED,
      TASK_STATUS.SKIPPED,
      TASK_STATUS.CANCELLED,
    ]);
    const affectedSessions = new Set();
    for (const [id, task] of this.tasks) {
      if (clearable.has(task.status)) {
        this.tasks.delete(id);
        const sessionId = extractSessionId(id);
        affectedSessions.add(sessionId);
      }
    }
    for (const sessionId of affectedSessions) {
      const taskIds = this.sessions.get(sessionId);
      if (!taskIds) continue;
      let canClean = true;
      for (const id of taskIds) {
        if (this.tasks.has(id)) {
          canClean = false;
          break;
        }
      }
      if (canClean) {
        megaClient.clearSession(sessionId);
        this.sessions.delete(sessionId);
      }
    }
  }

  getStatus() {
    return Array.from(this.tasks.values()).map((t) => this._sanitizeTask(t));
  }

  _tryCleanSession(taskId) {
    const sessionId = extractSessionId(taskId);
    const taskIds = this.sessions.get(sessionId);
    if (!taskIds) return;

    let completed = false;
    for (const id of taskIds) {
      const t = this.tasks.get(id);
      if (!t) continue;
      if (t.status === TASK_STATUS.COMPLETED) completed = true;
      else if (t.status !== TASK_STATUS.SKIPPED) return;
    }

    if (!completed) return;
    megaClient.clearSession(sessionId);
    this.sessions.delete(sessionId);
  }

  _sanitizeTask(task) {
    return Object.fromEntries(Object.entries(task).filter(
      ([key]) => !key.startsWith("_") && key !== "destPath",
    ));
  }
}
