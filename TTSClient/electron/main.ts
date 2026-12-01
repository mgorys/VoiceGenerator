import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { copyFile, readdir, readFile, mkdir, rm } from "node:fs/promises";
import { createInterface } from "node:readline";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "../..");
const serviceRoot = path.join(projectRoot, "TTSService");
const outputDir = path.join(serviceRoot, "outputs");
const voicesDir = path.join(serviceRoot, "voices");
const seedVcRoot = process.env.SEED_VC_ROOT ?? path.join(serviceRoot, "Seed-VC");
const pythonExe = process.env.VC_PYTHON ?? path.join(serviceRoot, ".vc-venv", "Scripts", "python.exe");
const inferenceScript = path.join(seedVcRoot, "inference.py");
const ttsPython = process.env.TTS_PYTHON ?? path.join(serviceRoot, ".venv", "Scripts", "python.exe");
const ttsWorkerPath = path.join(here, "tts_worker.py");

let window: BrowserWindow | null = null;
let currentStatus = "ready";
let currentMode: "tts" | "seedvc" = "tts";
let ttsWorker: ChildProcessWithoutNullStreams | null = null;
let ttsWorkerReady = false;
let pendingTts: ((result: { outputPath: string } | { error: string }) => void) | null = null;
let ttsRequestId = 0;

function setStatus(status: string) {
  currentStatus = status;
  window?.webContents.send("tts:status", status);
}

function stopTtsWorker() {
  const child = ttsWorker;
  ttsWorker = null;
  ttsWorkerReady = false;
  if (!child) return;
  pendingTts?.({ error: "Przerwano generowanie po zmianie trybu." });
  pendingTts = null;
  try { child.stdin.write(`${JSON.stringify({ type: "shutdown" })}\n`); } catch { /* Worker may already have exited. */ }
  child.kill();
}

function startTtsWorker() {
  if (ttsWorker) return;
  const child = spawn(ttsPython, [ttsWorkerPath], {
    cwd: serviceRoot,
    env: { ...process.env, TTS_OUTPUT_DIR: outputDir, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  ttsWorker = child;
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => {
    try {
      const message = JSON.parse(line) as { type: string; id?: number; path?: string; message?: string };
      if (message.type === "ready" && currentMode === "tts" && ttsWorker === child) {
        ttsWorkerReady = true;
        setStatus("ready");
      }
      if (message.type === "error" && currentMode === "tts" && ttsWorker === child) {
        if (pendingTts) {
          pendingTts({ error: message.message ?? "Wystąpił błąd generowania." });
          pendingTts = null;
          setStatus("ready");
        } else {
          setStatus("error");
        }
      }
      if (message.type === "complete" && currentMode === "tts" && ttsWorker === child && pendingTts) {
        pendingTts({ outputPath: message.path ?? "" });
        pendingTts = null;
        setStatus("ready");
      }
    } catch {
      // stdout is reserved for the JSON-lines protocol.
    }
  });
  child.stderr.on("data", (chunk: Buffer) => console.error(`[VoxCPM] ${chunk.toString().trimEnd()}`));
  child.on("error", (error) => {
    if (ttsWorker !== child) return;
    ttsWorkerReady = false;
    setStatus("error");
    pendingTts?.({ error: `Nie udało się uruchomić Pythona VoxCPM: ${error.message}` });
    pendingTts = null;
  });
  child.on("exit", (code) => {
    if (ttsWorker !== child) return;
    ttsWorker = null;
    ttsWorkerReady = false;
    if (pendingTts) {
      pendingTts({ error: `Proces VoxCPM zakończył się (kod ${code ?? "brak"}).` });
      pendingTts = null;
    }
    if (currentMode === "tts" && currentStatus !== "error") setStatus("offline");
  });
  setStatus("loading");
}

function createWindow() {
  window = new BrowserWindow({
    width: 1160,
    height: 820,
    minWidth: 900,
    minHeight: 680,
    backgroundColor: "#f5f4f0",
    title: "Głos — konwersja mowy",
    webPreferences: {
      preload: path.join(here, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  if (process.env.VITE_DEV_SERVER_URL) void window.loadURL(process.env.VITE_DEV_SERVER_URL);
  else void window.loadFile(path.join(projectRoot, "TTSClient", "dist", "index.html"));
  window.on("closed", () => { window = null; });
}

function runConversion(sourcePath: string, targetPath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const sourceExtension = path.extname(sourcePath) || ".wav";
    const uniqueName = `source_${randomUUID().replaceAll("-", "")}${sourceExtension}`;
    const stagedSource = path.join(outputDir, uniqueName);
    const sourceStem = path.basename(uniqueName).split(".")[0];
    const targetStem = path.basename(targetPath).split(".")[0];
    const expectedOutput = path.join(outputDir, `vc_${sourceStem}_${targetStem}_1.0_10_0.7.wav`);

    void copyFile(sourcePath, stagedSource).then(() => {
      const child = spawn(pythonExe, [
        inferenceScript,
        "--source", stagedSource,
        "--target", targetPath,
        "--output", outputDir,
        "--diffusion-steps", "10",
        "--length-adjust", "1.0",
        "--inference-cfg-rate", "0.7",
        "--f0-condition", "False",
        "--fp16", "True",
      ], {
        cwd: seedVcRoot,
        env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });

      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => console.log(`[Seed-VC] ${chunk.toString().trimEnd()}`));
      child.stderr.on("data", (chunk: Buffer) => { stderr = `${stderr}${chunk.toString()}`.slice(-6000); });
      child.on("error", (error) => reject(new Error(`Nie można uruchomić Seed-VC. Sprawdź instalację w TTSService/.vc-venv: ${error.message}`)));
      child.on("close", (code) => {
        void rm(stagedSource, { force: true });
        if (code !== 0) {
          reject(new Error(stderr.trim() || `Seed-VC zakończył działanie z kodem ${code ?? "brak"}.`));
          return;
        }
        resolve(expectedOutput);
      });
    }).catch((error: unknown) => reject(new Error(`Nie udało się przygotować nagrania: ${String(error)}`)));
  });
}

app.whenReady().then(() => {
  createWindow();

  ipcMain.handle("tts:set-mode", async (_event, mode: "tts" | "seedvc") => {
    if (mode !== "tts" && mode !== "seedvc") throw new Error("Nieznany tryb pracy.");
    if (currentStatus === "generating") throw new Error("Poczekaj na zakończenie bieżącego przetwarzania.");
    currentMode = mode;
    if (mode === "tts") {
      startTtsWorker();
      return currentStatus;
    }
    stopTtsWorker();
    setStatus("ready");
    return currentStatus;
  });

  ipcMain.handle("tts:get-voices", async () => {
    try {
      const supported = /\.(wav|flac|mp3|m4a|opus|ogg)$/i;
      return (await readdir(voicesDir)).filter((name) => supported.test(name)).map((name) => path.join(voicesDir, name));
    } catch {
      return [];
    }
  });
  ipcMain.handle("tts:get-status", () => currentStatus);
  ipcMain.handle("tts:generate", async (_event, request: { text: string; voicePath?: string }) => {
    if (currentMode !== "tts") throw new Error("Przełącz tryb na TTS, aby generować mowę z tekstu.");
    if (!ttsWorker || !ttsWorkerReady) throw new Error("Model VoxCPM nie jest jeszcze gotowy.");
    if (pendingTts) throw new Error("Generowanie już trwa.");
    if (request.voicePath) {
      const resolvedVoice = path.resolve(request.voicePath);
      if (!resolvedVoice.startsWith(`${path.resolve(voicesDir)}${path.sep}`)) throw new Error("Próbkę wybierz z TTSService/voices.");
    }
    await mkdir(outputDir, { recursive: true });
    const id = ++ttsRequestId;
    setStatus("generating");
    return new Promise<{ outputPath: string }>((resolve, reject) => {
      pendingTts = (result) => "error" in result ? reject(new Error(result.error)) : resolve(result);
      ttsWorker!.stdin.write(`${JSON.stringify({ id, text: request.text, voicePath: request.voicePath ?? null })}\n`);
    });
  });
  ipcMain.handle("tts:select-source", async () => {
    const result = await dialog.showOpenDialog({
      title: "Wybierz nagranie do konwersji",
      properties: ["openFile"],
      filters: [{ name: "Pliki audio", extensions: ["wav", "flac", "mp3", "m4a", "opus", "ogg"] }],
    });
    return result.canceled ? null : result.filePaths[0];
  });
  ipcMain.handle("tts:reveal-voices", async () => {
    await mkdir(voicesDir, { recursive: true });
    await shell.openPath(voicesDir);
  });
  ipcMain.handle("tts:reveal-output", async () => {
    await mkdir(outputDir, { recursive: true });
    await shell.openPath(outputDir);
  });
  ipcMain.handle("tts:convert", async (_event, request: { sourcePath: string; voicePath: string }) => {
    if (currentMode !== "seedvc") throw new Error("Przełącz tryb na Seed-VC, aby konwertować istniejące nagranie.");
    const voicePath = path.resolve(request.voicePath);
    if (!voicePath.startsWith(`${path.resolve(voicesDir)}${path.sep}`)) throw new Error("Próbkę docelowego głosu wybierz z TTSService/voices.");
    if (path.resolve(request.sourcePath) === voicePath) throw new Error("Wybierz różne pliki dla źródła i głosu docelowego.");
    await mkdir(outputDir, { recursive: true });
    setStatus("generating");
    try {
      const outputPath = await runConversion(request.sourcePath, voicePath);
      setStatus("ready");
      return { outputPath };
    } catch (error) {
      setStatus("ready");
      throw error;
    }
  });
  ipcMain.handle("tts:read-audio", async (_event, audioPath: string) => {
    const resolved = path.resolve(audioPath);
    if (!resolved.startsWith(`${path.resolve(outputDir)}${path.sep}`)) throw new Error("Nieprawidłowa ścieżka pliku audio.");
    return readFile(resolved);
  });
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => {
  stopTtsWorker();
  if (process.platform !== "darwin") app.quit();
});
