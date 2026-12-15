/* global process, Bun */
import path from "node:path";

const root = process.cwd();
const entry = path.join(root, "docs/src/docs-app.js");
const outDir = path.join(root, "docs/assets");

const result = await Bun.build({
    entrypoints: [entry],
    outdir: outDir,
    naming: "docs-app.bundle.js",
    format: "esm",
    target: "browser",
    minify: true,
});

if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("Docs bundle build failed");
}

console.log("generated:", path.join(outDir, "docs-app.bundle.js"));
