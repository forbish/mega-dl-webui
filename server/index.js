import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DownloadManager } from "./downloadManager.js";
import { asyncHandler, broadcastToClients } from "./utils.js";
import { isValidMegaUrl, requireArray, requireString } from "./validation.js";
import { WS_MESSAGE } from "./constants.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = process.env.PORT || 8080;
const DOWNLOAD_DIR = process.env.DOWNLOAD_DIR || "/data";
const parsedMaxConcurrent = parseInt(process.env.MAX_CONCURRENT, 10);
const MAX_CONCURRENT = parsedMaxConcurrent > 0 ? parsedMaxConcurrent : 4;
const parsedRetryCount = parseInt(process.env.RETRY_COUNT, 10);
const RETRY_COUNT = parsedRetryCount >= 0 ? parsedRetryCount : 12;
const VERIFY_DOWNLOADS = process.env.VERIFY_DOWNLOADS !== "false";

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "..", "public"), { maxAge: "1h" }));

const downloadManager = new DownloadManager(DOWNLOAD_DIR, {
  maxConcurrent: MAX_CONCURRENT,
  retryCount: RETRY_COUNT,
  verifyDownloads: VERIFY_DOWNLOADS,
});

app.post(
  "/api/load",
  asyncHandler(async (req, res) => {
    const { url } = req.body;
    if (!isValidMegaUrl(url)) {
      return res.status(400).json({ error: "Invalid MEGA URL" });
    }
    const tree = await downloadManager.addUrl(url);
    res.json(tree);
  }),
);

app.post(
  "/api/download",
  asyncHandler(async (req, res) => {
    const { fileIds } = req.body;
    requireArray(fileIds, "fileIds");
    const taskIds = await downloadManager.enqueueFiles(fileIds);
    res.json({ taskIds });
  }),
);

app.post(
  "/api/cancel",
  asyncHandler((req, res) => {
    const { taskId } = req.body;
    requireString(taskId, "taskId");
    downloadManager.cancelTask(taskId);
    res.json({ success: true });
  }),
);

app.post(
  "/api/retry",
  asyncHandler((req, res) => {
    const { taskId } = req.body;
    requireString(taskId, "taskId");
    downloadManager.retryTask(taskId);
    res.json({ success: true });
  }),
);

app.post(
  "/api/retry-all",
  asyncHandler((req, res) => {
    downloadManager.retryAllFailed();
    res.json({ success: true });
  }),
);

app.post(
  "/api/pause",
  asyncHandler((req, res) => {
    downloadManager.pause();
    broadcastFullStatus();
    res.json({ paused: downloadManager.paused });
  }),
);

app.post(
  "/api/resume",
  asyncHandler((req, res) => {
    downloadManager.resume();
    broadcastFullStatus();
    res.json({ paused: downloadManager.paused });
  }),
);

app.post(
  "/api/clear",
  asyncHandler((req, res) => {
    downloadManager.clearFinished();
    broadcastFullStatus();
    res.json({ success: true });
  }),
);

app.get(
  "/api/status",
  asyncHandler((req, res) => {
    res.json(downloadManager.getStatus());
  }),
);

app.get(
  "/api/settings",
  asyncHandler((req, res) => {
    res.json({
      verifyDownloads: downloadManager.verifyDownloads,
      paused: downloadManager.paused,
    });
  }),
);

app.patch(
  "/api/settings",
  asyncHandler((req, res) => {
    const { verifyDownloads } = req.body;
    if (typeof verifyDownloads === "boolean") {
      downloadManager.verifyDownloads = verifyDownloads;
    }
    res.json({
      verifyDownloads: downloadManager.verifyDownloads,
      paused: downloadManager.paused,
    });
  }),
);

app.get(
  "/api/health",
  asyncHandler((req, res) => {
    res.json({ status: "ok" });
  }),
);

if (process.env.NODE_ENV === "development") {
  app.post(
    "/api/demo",
    asyncHandler(async (req, res) => {
      const { populateDemo } = await import("./demo.js");
      populateDemo(downloadManager);
      res.json({ success: true });
    }),
  );
}

const server = createServer(app);

const wss = new WebSocketServer({ server, path: "/ws" });

const broadcastQueue = new Map();
downloadManager.on("task:update", (task) => {
  broadcastQueue.set(task.id, task);
});

function broadcastFullStatus() {
  broadcastQueue.clear();
  broadcastToClients(
    wss,
    JSON.stringify({
      type: WS_MESSAGE.STATUS,
      tasks: downloadManager.getStatus(),
      paused: downloadManager.paused,
    }),
  );
}

wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.on("error", () => ws.terminate());
  ws.on("pong", () => {
    ws.isAlive = true;
  });
  try {
    ws.send(
      JSON.stringify({
        type: WS_MESSAGE.STATUS,
        tasks: downloadManager.getStatus(),
        paused: downloadManager.paused,
      }),
    );
  } catch {
    /* client disconnected */
  }
});

const heartbeatInterval = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.readyState !== ws.OPEN) continue;
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

const broadcastFlushInterval = setInterval(() => {
  if (broadcastQueue.size === 0) return;
  const message = JSON.stringify({
    type: WS_MESSAGE.TASKS_UPDATE,
    data: Array.from(broadcastQueue.values()),
  });
  broadcastToClients(wss, message);
  broadcastQueue.clear();
}, 50);

server.listen(PORT, () => {
  console.log(`mega-dl-webui listening on port ${PORT}`);
  console.log(`Download directory: ${DOWNLOAD_DIR}`);
  console.log(`Max concurrent downloads: ${MAX_CONCURRENT}`);
  console.log(`Retry count: ${RETRY_COUNT}`);
  console.log(`Verify downloads: ${VERIFY_DOWNLOADS}`);
});

function shutdown() {
  console.log("Shutting down...");
  clearInterval(heartbeatInterval);
  clearInterval(broadcastFlushInterval);
  for (const client of wss.clients) {
    client.close();
  }
  downloadManager.cancelAll();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
