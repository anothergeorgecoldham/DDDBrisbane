const http = require("node:http");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".pdf": "application/pdf", ".ttf": "font/ttf" };
http.createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (!pathname.startsWith("/DDDBrisbane/")) { res.writeHead(404).end(); return; }
  const filename = path.resolve(root, pathname.slice("/DDDBrisbane/".length) || "index.html");
  if (!filename.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const content = await readFile(filename);
    res.writeHead(200, { "Content-Type": types[path.extname(filename)] || "application/octet-stream" }).end(content);
  } catch (error) {
    if (error.code !== "ENOENT") console.error(error);
    res.writeHead(error.code === "ENOENT" ? 404 : 500).end();
  }
}).listen(4173, "127.0.0.1");
