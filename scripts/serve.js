// Serves dist/ for the browser test: node scripts/serve.js [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist/", import.meta.url));
const port = Number(process.argv[2] || 4173);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname)).replace(/^(\.\.[/\\])+/, "");
    try {
        const body = await readFile(join(root, path == "/" ? "example.html" : path));
        response.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream" });
        response.end(body);
    } catch (e) {
        response.writeHead(404).end("not found");
    }
}).listen(port, "localhost", () => console.log("http://localhost:" + port + "/example.html"));
