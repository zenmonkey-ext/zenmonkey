import { watch } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const watchDir = path.join(root, "src");
const buildScript = path.join(root, "scripts/build-gm-runtime.mjs");

let timer;
let running = false;
let queued = false;

function runBuild(reason = "change") {
    if (running) {
        queued = true;
        return;
    }

    running = true;
    const child = spawn(process.execPath, [buildScript], {
        cwd: root,
        stdio: "inherit",
    });

    child.on("exit", (code) => {
        running = false;
        if (code !== 0) console.error(`[gm-runtime] build failed (${reason})`);
        if (queued) {
            queued = false;
            runBuild("queued");
        }
    });
}

runBuild("startup");

watch(watchDir, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
        console.log(`[gm-runtime] change detected: ${filename}`);
        runBuild(filename);
    }, 50);
});

console.log(`[gm-runtime] watching ${watchDir}`);
