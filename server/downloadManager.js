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
    };

    const sessionId = extractSessionId(id);
    megaClient.retainSession(sessionId);
    if (!this.sessions.has(sessionId)) this.sessions.set(sessionId, new Set());
    this.sessions.get(sessionId).add(id);

    this.tasks.set(id, task);
    this.queue.push(id);
    taskIds.push(id);
    this.emit("task:update", this._sanitizeTask(task));
  }

  _processQueue() {
    if (this.paused) return;
    while (this.activeCount < this.maxConcurrent && this.queue.length > 0) {
      const id = this.queue[0];
      const task = this.tasks.get(id);
      if (task?._controller) return;
      this.queue.shift();
      if (!task || task.status !== TASK_STATUS.PENDING) continue;
      this.activeCount++;
      this._downloadTask(task).finally(() => {
        this.activeCount--;
        this._processQueue();
      });
    }
  }

  async _downloadTask(task) {
    const controller = new AbortController();
    const { signal } = controller;
    task._controller = controller;
    task.status = TASK_STATUS.DOWNLOADING;
    task.startedAt = new Date().toISOString();
    this.emit("task:update", this._sanitizeTask(task));

    const partPath = task.destPath + ".part";
    const paths = [task.destPath, partPath];
    const available = paths.every((file) => !this.activePaths.has(file));
    if (available) paths.forEach((file) => this.activePaths.add(file));
    try {
      if (!available) throw new Error("Another download is using this destination");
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
      const stat = fs.statSync(partPath, { throwIfNoEntry: false });
      let completePart = stat?.size === task.size;

      if (completePart && shouldVerify) {
        task.bytesDownloaded = task.size;
        try {
          await this._verifyTask(task, megaNode, partPath, signal);
        } catch (error) {
          signal.throwIfAborted();
          if (error.message !== "MAC verification failed") throw error;
          completePart = false;
        }
      }
      if (!completePart) {
        const start = stat?.size < task.size ? stat.size : 0;
        await this._transferTask(task, megaNode, partPath, start, signal);
        if (fs.statSync(partPath).size !== task.size) {
          throw new Error("Downloaded file size does not match MEGA metadata");
        }
        task.bytesDownloaded = task.size;
        if (shouldVerify) await this._verifyTask(task, megaNode, partPath, signal);
      }

      signal.throwIfAborted();
      if (fs.statSync(task.destPath, { throwIfNoEntry: false })) {
        throw new Error(`Destination already exists: ${task.name}`);
      }
      fs.renameSync(partPath, task.destPath);
      task.status = TASK_STATUS.COMPLETED;
      task.bytesDownloaded = task.size;
      task.completedAt = new Date().toISOString();
      console.log(`Completed: ${task.name}`);
    } catch (err) {
      if (!signal.aborted) {
        task.status = TASK_STATUS.FAILED;
        task.error = err.message;
        console.error(`Failed: ${task.name} - ${err.message}`);
      }
    } finally {
      if (available) paths.forEach((file) => this.activePaths.delete(file));
      task.speed = 0;
      task._stream = null;
      task._tracker = null;
      task._controller = null;
      if (!signal.aborted) this.emit("task:update", this._sanitizeTask(task));
      this._tryCleanSession(task.id);
    }
  }

  async _transferTask(task, megaNode, partPath, start, signal) {
    signal.throwIfAborted();
    task.bytesDownloaded = start;
    task.status = this.paused ? TASK_STATUS.PAUSED : TASK_STATUS.DOWNLOADING;
    const tracker = new ProgressTracker(task.size);
    tracker.reset(start);
    task._tracker = tracker;
    const { stream } = megaClient.downloadFile(megaNode, {
      start,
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
    const transfer = pipeline(
      stream,
      fs.createWriteStream(partPath, { flags: start ? "a" : "w" }),
      { signal },
    );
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

    for (const id of taskIds) {
      const t = this.tasks.get(id);
      if (!t) continue;
      if (
        t.status === TASK_STATUS.PENDING ||
        t.status === TASK_STATUS.DOWNLOADING ||
        t.status === TASK_STATUS.PAUSED ||
        t.status === TASK_STATUS.VERIFYING
      )
        return;
      if (t.status === TASK_STATUS.FAILED || t.status === TASK_STATUS.CANCELLED)
        return;
    }

    megaClient.clearSession(sessionId);
    this.sessions.delete(sessionId);
  }

  _sanitizeTask(task) {
    return Object.fromEntries(Object.entries(task).filter(
      ([key]) => !key.startsWith("_") && key !== "destPath",
    ));
  }
}
