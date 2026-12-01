"use strict";

// electron/preload.ts
var import_electron = require("electron");
import_electron.contextBridge.exposeInMainWorld("tts", {
  setMode: (mode) => import_electron.ipcRenderer.invoke("tts:set-mode", mode),
  getVoices: () => import_electron.ipcRenderer.invoke("tts:get-voices"),
  getStatus: () => import_electron.ipcRenderer.invoke("tts:get-status"),
  generate: (request) => import_electron.ipcRenderer.invoke("tts:generate", request),
  selectSource: () => import_electron.ipcRenderer.invoke("tts:select-source"),
  convert: (request) => import_electron.ipcRenderer.invoke("tts:convert", request),
  readAudio: (path) => import_electron.ipcRenderer.invoke("tts:read-audio", path),
  revealVoices: () => import_electron.ipcRenderer.invoke("tts:reveal-voices"),
  revealOutput: () => import_electron.ipcRenderer.invoke("tts:reveal-output"),
  onStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    import_electron.ipcRenderer.on("tts:status", listener);
    return () => import_electron.ipcRenderer.removeListener("tts:status", listener);
  }
});
