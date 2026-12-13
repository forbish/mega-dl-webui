import path from "node:path";

const filenameCollator = new Intl.Collator("en", { numeric: true });

export function compareNodeNames(a, b) {
  return filenameCollator.compare(a.name, b.name);
}

export function asyncHandler(fn) {
  return (req, res) => {
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error("Handler error:", err.message);
      res.status(err.status || 500).json({ error: err.message });
    });
  };
}

export function assertPathSafe(basePath, targetPath) {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(path.resolve(basePath) + path.sep)) {
    throw new Error("Path traversal detected");
  }
}

export function broadcastToClients(wss, message) {
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      try {
        client.send(message);
      } catch {
        // client disconnected
      }
    }
  }
}
