import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(here, "../dist-electron");
await mkdir(output, { recursive: true });
await copyFile(path.join(here, "tts_worker.py"), path.join(output, "tts_worker.py"));
