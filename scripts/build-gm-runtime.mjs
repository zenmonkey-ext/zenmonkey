/* global process, Bun */
import { rollup } from "rollup";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

function parseBuildArgs(argv) {
    let target = "firefox";
    let outDirArg = "dist";

    for (const arg of argv) {
        if (arg.startsWith("--target=")) {
            target = arg.slice("--target=".length);
        } else if (arg.startsWith("--out-dir=")) {
            outDirArg = arg.slice("--out-dir=".length);
        }
    }

    if (target !== "firefox" && target !== "chrome") {
        throw new Error(`Unsupported build target "${target}". Expected "firefox" or "chrome".`);
    }

    return { target, outDirArg };
}

function buildTargetManifest(baseManifest, target) {
    const manifest = structuredClone(baseManifest);
    const permissions = new Set(manifest.permissions);

    if (target === "chrome") {
        permissions.delete("contextualIdentities");
        permissions.delete("publicSuffix");
        permissions.add("offscreen");
        permissions.add("userScripts");

        manifest.background = {
            service_worker: "js/worker.js",
            type: "module",
        };
        delete manifest.optional_permissions;
        delete manifest.browser_specific_settings;
    } else {
        permissions.delete("offscreen");
        permissions.delete("userScripts");
        permissions.add("contextualIdentities");
        permissions.add("publicSuffix");

        manifest.background = {
            scripts: ["js/worker.js"],
            type: "module",
        };
        manifest.optional_permissions = ["userScripts"];
    }

    manifest.permissions = [...permissions];
    return manifest;
}

const { target, outDirArg } = parseBuildArgs(process.argv.slice(2));
const root = process.cwd();
const srcDir = path.join(root, "src");
const distDir = path.resolve(root, outDirArg);
const input = path.join(root, "src/js/gm-runtime/index.js");
const outDir = path.join(distDir, "js/generated");
const outFile = path.join(outDir, "gm-runtime.source.js");

await rm(distDir, { recursive: true, force: true });
await cp(srcDir, distDir, {
    recursive: true,
    filter: (sourcePath) => !sourcePath.endsWith(".test.js"),
});

const baseManifest = JSON.parse(await readFile(path.join(srcDir, "manifest.json"), "utf8"));
const targetManifest = buildTargetManifest(baseManifest, target);
await writeFile(path.join(distDir, "manifest.json"), `${JSON.stringify(targetManifest, undefined, 4)}\n`, "utf8");

const bundle = await rollup({ input });
const { output } = await bundle.generate({
    format: "iife",
    name: "createGM",
    exports: "default",
});

const code = output[0].code.trimEnd();
const escaped = code
    .replaceAll("\\", "\\\\")
    .replaceAll("`", "\\`")
    .replaceAll("${", "\\${");
const source = `// Generated from src/js/gm-runtime/* by scripts/build-gm-runtime.mjs\nexport const GM_RUNTIME_SOURCE = /* js */ \`\n${escaped}\n\`;\n`;

await mkdir(outDir, { recursive: true });
await writeFile(outFile, source, "utf8");
await bundle.close();

const editorEntry = path.join(root, "src/js/editor/codemirror.js");
const editorBuild = await Bun.build({
    entrypoints: [editorEntry],
    outdir: outDir,
    naming: "codemirror.bundle.js",
    format: "esm",
    target: "browser",
    minify: true,
});

if (!editorBuild.success) {
    for (const log of editorBuild.logs) console.error(log);
    throw new Error("CodeMirror bundle build failed");
}

console.log(`target: ${target} -> ${distDir}`);
console.log("generated:", outFile);
console.log("generated:", path.join(outDir, "codemirror.bundle.js"));
