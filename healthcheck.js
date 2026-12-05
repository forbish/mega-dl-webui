import http from "node:http";

const port = process.env.PORT || 8080;
const req = http.get({ host: "127.0.0.1", port, path: "/api/health" }, (res) => {
  process.exit(res.statusCode === 200 ? 0 : 1);
});

req.on("error", () => process.exit(1));
req.setTimeout(4000, () => {
  req.destroy();
  process.exit(1);
});
