import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import { test } from "node:test";
import { encrypt, File } from "megajs";
import { TASK_STATUS } from "../server/constants.js";
import { DownloadManager } from "../server/downloadManager.js";
import { getNodeById } from "../server/megaClient.js";

async function setup(t, options, file) {
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), "mega-dl-test-"));
  const dest = path.join(downloadDir, "example.bin");
  const part = dest + ".part";
  t.after(() => {
    fs.rmSync(dest, { force: true });
    fs.rmSync(part, { force: true });
    fs.rmSync(part + ".owner", { force: true });
    fs.rmdirSync(downloadDir);
  });
  t.mock.method(File, "fromURL", (downloadId) => ({
    name: path.basename(dest),
    downloadId,
    key: Buffer.alloc(32),
    size: 4,
    api: {},
    async loadAttributes() {},
    ...file,
  }));

  const manager = new DownloadManager(downloadDir, options);
  const tree = await manager.addUrl("unused");
  return { manager, id: tree.id, dest, part, tree };
}

function waitForTask(manager, ...statuses) {
  return new Promise((resolve) => {
    const update = (task) => {
      if (!statuses.includes(task.status)) return;
      manager.off("task:update", update);
      resolve(task);
    };
    manager.on("task:update", update);
  });
}

async function seedPartial(manager, id, part, contents) {
  const source = getNodeById(id);
  const download = source.download;
  source.download = () => {
    throw new Error("Fixture transfer stopped");
  };
  try {
    const failed = waitForTask(manager, TASK_STATUS.FAILED);
    await manager.enqueueFiles([id]);
    assert.equal((await failed).error, "Fixture transfer stopped");
  } finally {
    source.download = download;
  }
  fs.writeFileSync(part, contents);
}

test("sorts folder filenames numerically and keeps the input order for equal numbers", async (t) => {
  const names = ["file10.txt", "file2.txt", "file02.txt", "file1.txt"];
  const children = names.map((name) => ({ name, size: 4 }));
  const { manager, id, dest, tree } = await setup(t, {}, {
    name: "folder",
    directory: true,
    children,
  });
  const expected = ["file1.txt", "file2.txt", "file02.txt", "file10.txt"];
  const folder = path.join(path.dirname(dest), "folder");

  manager.pause();
  try {
    const taskIds = await manager.enqueueFiles([id]);
    assert.deepEqual(tree.children.map(({ name }) => name), expected);
    assert.deepEqual(taskIds.map((taskId) => manager.tasks.get(taskId).name), expected);
    assert.deepEqual(children.map(({ name }) => name), names);
  } finally {
    fs.rmdirSync(folder);
  }
});

test("promotes a complete partial without another transfer", async (t) => {
  const download = t.mock.fn();
  const { manager, id, dest, part } = await setup(t, { verifyDownloads: false }, { download });
  await seedPartial(manager, id, part, "data");

  const completed = waitForTask(manager, TASK_STATUS.COMPLETED);
  await manager.enqueueFiles([id]);
  await completed;

  assert.equal(download.mock.callCount(), 0);
  assert.equal(fs.readFileSync(dest, "utf8"), "data");
  assert.equal(fs.existsSync(part), false);
});

test("reports an integrity conflict without replacing an existing same-size file", async (t) => {
  const download = t.mock.fn();
  const { manager, id, dest, part } = await setup(t, {}, {
    key: Buffer.alloc(32),
    download,
  });
  fs.writeFileSync(dest, "data");

  await manager.enqueueFiles([id]);
  const task = manager.tasks.get(id);
  const failed =
    task.status === TASK_STATUS.VERIFYING
      ? await waitForTask(manager, TASK_STATUS.FAILED)
      : task;
  assert.equal(failed.status, TASK_STATUS.FAILED);
  assert.match(failed.error, /existing file.*integrity/i);
  assert.equal(download.mock.callCount(), 0);
  assert.equal(fs.readFileSync(dest, "utf8"), "data");
  assert.equal(fs.existsSync(part), false);
});

async function keyFor(data) {
  const stream = encrypt(Buffer.alloc(24));
  stream.resume();
  const end = once(stream, "end");
  stream.end(data);
  await end;
  return stream.key;
}

test("skips an existing file that passes integrity verification", async (t) => {
  const download = t.mock.fn();
  const { manager, id, dest } = await setup(t, {}, {
    key: await keyFor("data"),
    download,
  });
  fs.writeFileSync(dest, "data");

  const skipped = waitForTask(manager, TASK_STATUS.SKIPPED);
  await manager.enqueueFiles([id]);
  assert.equal(manager.tasks.get(id).status, TASK_STATUS.VERIFYING);
  await skipped;
  assert.equal(download.mock.callCount(), 0);
});

test("a skip-only selection leaves other files in the loaded share available", async (t) => {
  const key = await keyFor("data");
  const { manager, dest, tree } = await setup(t, {}, {
    name: "share",
    directory: true,
    children: [
      { name: "existing.bin", size: 4, key },
      { name: "later.bin", size: 4, key },
    ],
  });
  const folder = path.join(path.dirname(dest), "share");
  const existing = path.join(folder, "existing.bin");
  fs.mkdirSync(folder);
  fs.writeFileSync(existing, "data");

  try {
    const [first, later] = tree.children;
    const skipped = waitForTask(manager, TASK_STATUS.SKIPPED);
    await manager.enqueueFiles([first.id]);
    await skipped;
    manager.pause();
    assert.deepEqual(await manager.enqueueFiles([later.id]), [later.id]);
  } finally {
    fs.unlinkSync(existing);
    fs.rmdirSync(folder);
  }
});

test("overlapping existing-file checks wait for the destination", async (t) => {
  const download = t.mock.fn();
  const { manager, id, dest } = await setup(t, {}, {
    key: await keyFor("data"),
    download,
  });
  const second = await manager.addUrl("unused");
  fs.writeFileSync(dest, "data");

  const skipped = waitForTask(manager, TASK_STATUS.SKIPPED);
  await manager.enqueueFiles([id, second.id]);
  await skipped;
  const next = manager.tasks.get(second.id);
  assert.notEqual(next.status, TASK_STATUS.FAILED, next.error);
  if (next.status !== TASK_STATUS.SKIPPED) {
    assert.equal(
      (await waitForTask(manager, TASK_STATUS.SKIPPED, TASK_STATUS.FAILED)).status,
      TASK_STATUS.SKIPPED,
    );
  }
  assert.equal(download.mock.callCount(), 0);
});

test("waits for a manual retry after a complete partial fails verification", async (t) => {
  const download = t.mock.fn(() => Readable.from([Buffer.from("data")]));
  const { manager, id, dest, part } = await setup(t, {}, {
    key: await keyFor("data"),
    download,
  });
  await seedPartial(manager, id, part, "bad!");

  const checked = waitForTask(manager, TASK_STATUS.FAILED, TASK_STATUS.COMPLETED);
  await manager.enqueueFiles([id]);
  assert.equal((await checked).status, TASK_STATUS.FAILED);
  assert.equal(download.mock.callCount(), 0);
  assert.equal(fs.existsSync(dest), false);
  assert.equal(fs.readFileSync(part, "utf8"), "bad!");

  const completed = waitForTask(manager, TASK_STATUS.COMPLETED);
  manager.retryTask(id);
  await completed;
  assert.equal(download.mock.callCount(), 1);
  assert.equal(download.mock.calls[0].arguments[0].start, 0);
  assert.equal(fs.readFileSync(dest, "utf8"), "data");
});

test("restarts a failed resumed download from zero when the user retries", async (t) => {
  const download = t.mock.fn(({ start }) =>
    Readable.from([Buffer.from("data".slice(start))]),
  );
  const { manager, id, dest, part } = await setup(t, {}, {
    key: await keyFor("data"),
    download,
  });
  await seedPartial(manager, id, part, "xx");
  let verifications = 0;
  manager.on("task:update", ({ status }) => {
    if (status === TASK_STATUS.VERIFYING) verifications++;
  });

  const failed = waitForTask(manager, TASK_STATUS.FAILED);
  await manager.enqueueFiles([id]);
  assert.match((await failed).error, /MAC verification failed/);
  assert.equal(download.mock.callCount(), 1);
  assert.equal(fs.existsSync(dest), false);

  const completed = waitForTask(manager, TASK_STATUS.COMPLETED);
  manager.retryAllFailed();
  await completed;
  assert.deepEqual(
    download.mock.calls.map(({ arguments: [options] }) => options.start),
    [2, 0],
  );
  assert.equal(verifications, 2);
  assert.equal(fs.readFileSync(dest, "utf8"), "data");
});

test("automatically resumes a short response at the saved byte offset", async (t) => {
  const plain = "0123456789abcdef0123456789abcdef";
  const stream = encrypt(Buffer.alloc(24));
  stream.end(plain);
  const ciphertext = [];
  for await (const chunk of stream) ciphertext.push(chunk);
  const data = Buffer.concat(ciphertext);
  const requests = [];
  const { manager, id, dest } = await setup(t, {}, {
    key: stream.key,
    size: data.length,
    download: File.prototype.download,
    api: {
      request: (_options, callback) =>
        callback(null, { g: "https://fixture.example", s: data.length }),
      fetch: async (url) => {
        requests.push(new URL(url).pathname);
        return new Response(
          requests.length === 1 ? data.subarray(0, 16) : data.subarray(16),
        );
      },
    },
  });

  const checked = waitForTask(manager, TASK_STATUS.FAILED, TASK_STATUS.COMPLETED);
  await manager.enqueueFiles([id]);
  assert.equal((await checked).status, TASK_STATUS.COMPLETED);
  assert.deepEqual(requests, ["/0-31", "/16-31"]);
  assert.equal(fs.readFileSync(dest, "utf8"), plain);
});

test("keeps a short partial when its retry makes no progress", async (t) => {
  const download = t.mock.fn(({ start }) =>
    Readable.from(start === 0 ? [Buffer.from("ab")] : []),
  );
  const { manager, id, dest, part } = await setup(t, { verifyDownloads: false }, {
    download,
  });

  const failed = waitForTask(manager, TASK_STATUS.FAILED);
  await manager.enqueueFiles([id]);
  assert.match((await failed).error, /file size/);
  assert.equal(download.mock.callCount(), 2);
  assert.equal(fs.existsSync(dest), false);
  assert.equal(fs.readFileSync(part, "utf8"), "ab");
});

test("preserves a partial when a different share has the same file name and size", async (t) => {
  const download = t.mock.fn(({ start }) =>
    Readable.from([Buffer.from(start === 0 ? "ab" : "CD")]),
  );
  const { manager, id, dest, part } = await setup(t, { verifyDownloads: false, retryCount: 0 }, {
    download,
  });

  const firstFailed = waitForTask(manager, TASK_STATUS.FAILED);
  await manager.enqueueFiles([id]);
  await firstFailed;

  const other = await manager.addUrl("other-share");
  const checked = waitForTask(manager, TASK_STATUS.FAILED, TASK_STATUS.COMPLETED);
  await manager.enqueueFiles([other.id]);
  const task = await checked;
  assert.equal(task.status, TASK_STATUS.FAILED);
  assert.match(task.error, /partial.*different MEGA file/i);
  assert.equal(download.mock.callCount(), 1);
  assert.equal(fs.readFileSync(part, "utf8"), "ab");
  assert.equal(fs.existsSync(dest), false);
});

test("resumes an owned partial after the same link is loaded into a new manager", async (t) => {
  const download = t.mock.fn(({ start }) =>
    Readable.from([Buffer.from(start === 0 ? "ab" : "cd")]),
  );
  const options = { verifyDownloads: false, retryCount: 0 };
  const { manager, id, dest, part } = await setup(t, options, { download });

  const failed = waitForTask(manager, TASK_STATUS.FAILED);
  await manager.enqueueFiles([id]);
  await failed;

  const restarted = new DownloadManager(path.dirname(dest), options);
  const same = await restarted.addUrl("unused");
  assert.notEqual(same.id, id);
  const checked = waitForTask(restarted, TASK_STATUS.FAILED, TASK_STATUS.COMPLETED);
  await restarted.enqueueFiles([same.id]);
  assert.equal((await checked).status, TASK_STATUS.COMPLETED);
  assert.deepEqual(download.mock.calls.map(({ arguments: [opts] }) => opts.start), [0, 2]);
  assert.equal(fs.readFileSync(dest, "utf8"), "abcd");
  assert.equal(fs.existsSync(part + ".owner"), false);
});

test("rejects and keeps a legacy partial whose source is unknown", async (t) => {
  const download = t.mock.fn(() => Readable.from([Buffer.from("cd")]));
  const { manager, id, dest, part } = await setup(t, { verifyDownloads: false }, { download });
  fs.writeFileSync(part, "ab");

  const checked = waitForTask(manager, TASK_STATUS.FAILED, TASK_STATUS.COMPLETED);
  await manager.enqueueFiles([id]);
  const task = await checked;
  assert.equal(task.status, TASK_STATUS.FAILED);
  assert.match(task.error, /partial.*unknown source/i);
  assert.equal(download.mock.callCount(), 0);
  assert.equal(fs.readFileSync(part, "utf8"), "ab");
  assert.equal(fs.existsSync(dest), false);
});

test("keeps a stale ownership marker and the replacement partial untouched", async (t) => {
  const download = t.mock.fn(() => Readable.from([Buffer.from("cd")]));
  const { manager, id, dest, part } = await setup(t, { verifyDownloads: false }, { download });
  await seedPartial(manager, id, part, "ab");
  const moved = part + ".saved";
  fs.renameSync(part, moved);

  try {
    fs.writeFileSync(part, "xx");
    const marker = fs.readFileSync(part + ".owner", "utf8");
    const checked = waitForTask(manager, TASK_STATUS.FAILED, TASK_STATUS.COMPLETED);
    await manager.enqueueFiles([id]);
    assert.match((await checked).error, /partial.*replaced/i);
    assert.equal(download.mock.callCount(), 0);
    assert.equal(fs.readFileSync(part, "utf8"), "xx");
    assert.equal(fs.readFileSync(part + ".owner", "utf8"), marker);
    assert.equal(fs.existsSync(dest), false);
  } finally {
    fs.rmSync(moved, { force: true });
  }
});

test("cancels active verification and serializes an immediate retry", async (t) => {
  const { manager, id, dest, part } = await setup(t, {}, { key: Buffer.alloc(32) });
  await seedPartial(manager, id, part, "data");
  const firstRead = new PassThrough();
  let reads = 0;
  t.mock.method(fs, "createReadStream", () => {
    if (++reads === 1) return firstRead;
    assert.equal(firstRead.closed, true);
    return new PassThrough();
  });

  await manager.enqueueFiles([id]);
  const closed = once(firstRead, "close").catch((error) => {
    assert.equal(error.name, "AbortError");
  });
  manager.cancelTask(id);
  const verifying = waitForTask(manager, TASK_STATUS.VERIFYING);
  manager.retryTask(id);
  await verifying;
  assert.equal(reads, 2);
  manager.cancelTask(id);
  await closed;
  assert.equal(manager.tasks.get(id).status, TASK_STATUS.CANCELLED);
  assert.equal(fs.existsSync(dest), false);
  assert.equal(fs.readFileSync(part, "utf8"), "data");
});
