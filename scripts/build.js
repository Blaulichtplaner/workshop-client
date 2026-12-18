// Builds dist/client.js (one file, no runtime dependencies) and copies the
// example page to dist/example.html.
import { build } from "esbuild";
import { copyFile, mkdir, readFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));

await mkdir(new URL("dist/", root), { recursive: true });
await build({
    entryPoints: [new URL("src/index.js", root).pathname],
    outfile: new URL("dist/client.js", root).pathname,
    bundle: true,
    format: "esm",
    target: ["es2022", "chrome111", "safari16.4", "firefox115", "edge111"],
    minify: true,
    sourcemap: false,
    legalComments: "none",
    banner: { js: `/* <blp-workshops> ${pkg.version}, Blaulichtplaner Workshops – https://api.blaulichtplaner.app/api/workshops/v1/ */` },
});
await copyFile(new URL("example/example.html", root), new URL("dist/example.html", root));
console.log("dist/client.js und dist/example.html gebaut");
