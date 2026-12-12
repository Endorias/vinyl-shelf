// Serves the site on this computer: npm start
// No packages needed.

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

// Spotify login is registered to this exact address, so don't change it lightly.
const HOST = "127.0.0.1";
const PORT = 8765;
const ROOT = __dirname;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
  ".woff2": "font/woff2",
};

// The file a request asks for, or null if it points outside the site's folder.
function fileFor(url) {
  let name;
  try {
    name = decodeURIComponent(new URL(url, `http://${HOST}`).pathname);
  } catch {
    return null;
  }
  if (name.endsWith("/")) name += "index.html";
  const file = path.join(ROOT, name);
  return file.startsWith(ROOT + path.sep) ? file : null;
}

const server = http.createServer(async (request, response) => {
  const file = fileFor(request.url);
  try {
    if (!file) throw new Error("outside the site");
    const body = await fs.readFile(file);
    response.writeHead(200, {
      "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "no-cache", // so a plain reload shows changes
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE"
    ? `Port ${PORT} is busy. Vinyl Shelf is probably running already: open http://${HOST}:${PORT}/`
    : error.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Vinyl Shelf is running at http://${HOST}:${PORT}/`);
  console.log("Press Ctrl+C to stop.");
});
