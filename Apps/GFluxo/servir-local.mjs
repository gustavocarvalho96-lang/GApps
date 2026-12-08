import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";

const root = new URL("../../", import.meta.url);
const allowed = /^\/(?:GFluxo\.html|Apps\/Shared\/(?:browser-compat\.js|ui\.css|logo-stethoscope-c\.svg)|Apps\/GFluxo\/(?:app\.js|attendance-(?:ocr|names)\.js|styles\.css|vendor\/(?:[\w.-]+\/)?[\w.-]+))$/;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm"
};

export function createGFluxoServer() {
  return createServer(async (request, response) => {
    if (request.method !== "GET") return response.writeHead(405).end();
    if (!/^127\.0\.0\.1:\d+$/.test(request.headers.host || "")) return response.writeHead(403).end();
    const pathname = request.url.split("?")[0];
    const path = pathname === "/" ? "/GFluxo.html" : pathname;
    if (!allowed.test(path)) return response.writeHead(404).end();
    try {
      const body = await readFile(new URL("." + path, root));
      return response.writeHead(200, {
        "Content-Type": types[extname(path)] || "application/octet-stream",
        "X-Content-Type-Options": "nosniff"
      }).end(body);
    } catch {
      return response.writeHead(404).end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createGFluxoServer();
  server.listen(8765, "127.0.0.1", () => {
    console.log("Abra http://127.0.0.1:8765/GFluxo.html no navegador. Ctrl+C encerra o servidor.");
  });
}
