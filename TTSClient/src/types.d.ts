export {};

declare global {
  interface Window {
    tts?: {
      setMode: (mode: "tts" | "seedvc") => Promise<string>;
      getVoices: () => Promise<string[]>;
      getStatus: () => Promise<string>;
      generate: (request: { text: string; voicePath?: string }) => Promise<{ outputPath: string }>;
      selectSource: () => Promise<string | null>;
      convert: (request: { sourcePath: string; voicePath: string }) => Promise<{ outputPath: string }>;
      readAudio: (path: string) => Promise<ArrayBuffer>;
      revealVoices: () => Promise<void>;
      revealOutput: () => Promise<void>;
      onStatus: (callback: (status: string) => void) => () => void;
    };
  }
}
