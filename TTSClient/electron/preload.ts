import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("tts", {
  setMode: (mode: "tts" | "seedvc") => ipcRenderer.invoke("tts:set-mode", mode),
  getVoices: () => ipcRenderer.invoke("tts:get-voices"),
  getStatus: () => ipcRenderer.invoke("tts:get-status"),
  generate: (request: { text: string; voicePath?: string }) => ipcRenderer.invoke("tts:generate", request),
  selectSource: () => ipcRenderer.invoke("tts:select-source"),
  convert: (request: { sourcePath: string; voicePath: string }) => ipcRenderer.invoke("tts:convert", request),
  readAudio: (path: string) => ipcRenderer.invoke("tts:read-audio", path),
  revealVoices: () => ipcRenderer.invoke("tts:reveal-voices"),
  revealOutput: () => ipcRenderer.invoke("tts:reveal-output"),
  onStatus: (callback: (status: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: string) => callback(status);
    ipcRenderer.on("tts:status", listener);
    return () => ipcRenderer.removeListener("tts:status", listener);
  },
});
