/* global process, Bun */
import { mkdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";

function parseTargets(argv) {
    let targetArg = "all";

    for (const arg of argv) {
        if (arg.startsWith("--target=")) {
            targetArg = arg.slice("--target=".length);
        }
    }

    if (targetArg === "all") return ["firefox", "chrome"];
    if (targetArg === "firefox" || targetArg === "chrome") return [targetArg];
    throw new Error(`Unsupported package target "${targetArg}". Expected "all", "firefox", or "chrome".`);
}

function runCommand(cmd, cwd) {
    const result = Bun.spawnSync(cmd, { cwd, stdout: "inherit", stderr: "inherit" });
    if (result.exitCode !== 0) {
        throw new Error(`Command failed (${result.exitCode}): ${cmd.join(" ")}`);
    }
}

function createZipArchive(sourceDir, zipPath) {
    if (process.platform === "win32") {
        const escapedSrc = sourceDir.replaceAll("'", "''");
        const escapedDest = zipPath.replaceAll("'", "''");
        runCommand([
            "powershell",
            "-NoProfile",
            "-Command",
            `Compress-Archive -Path '${escapedSrc}${path.sep}*' -DestinationPath '${escapedDest}' -Force`,
        ], process.cwd());
        return;
    }

    runCommand(["zip", "-r", "-q", zipPath, "."], sourceDir);
}

const targets = parseTargets(process.argv.slice(2));
const root = process.cwd();
const manifest = JSON.parse(await readFile(path.join(root, "src/manifest.json"), "utf8"));
const version = manifest.version ?? "1.0.0";
const releaseDir = path.join(root, "release");
const stagingRoot = path.join(root, ".tmp-pack");

await mkdir(releaseDir, { recursive: true });
await rm(stagingRoot, { recursive: true, force: true });

try {
    for (const target of targets) {
        const stageDir = path.join(stagingRoot, target);
        const zipName = `zenmonkey-${version}-${target}.zip`;
        const zipPath = path.join(releaseDir, zipName);

        runCommand(["bun", "scripts/build-gm-runtime.mjs", `--target=${target}`, `--out-dir=${stageDir}`], root);
        await rm(zipPath, { force: true });
        createZipArchive(stageDir, zipPath);

        const info = await stat(zipPath);
        console.log(`packaged: ${zipPath} (${info.size} bytes)`);
    }
} finally {
    await rm(stagingRoot, { recursive: true, force: true });
}
