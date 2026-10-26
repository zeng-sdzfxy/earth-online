import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const html = readFileSync("tests/fixtures/voice-audition.html");
createServer((req, res) => {
  if (req.method !== "GET" || req.url !== "/") {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src https://help-static-aliyun-doc.aliyuncs.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
  res.end(html);
}).listen(3151, "127.0.0.1", () =>
  console.log(
    "Official voice audition preview: http://localhost:3151/ (no synthesis calls, no credentials)",
  ),
);
