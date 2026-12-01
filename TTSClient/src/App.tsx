import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, AudioWaveform, Check, ChevronDown, FileAudio2, FolderOpen, Mic2, Pause, Play, RefreshCw, Sparkles, Upload, WandSparkles } from "lucide-react";

type Mode = "tts" | "seedvc";
type Status = "loading" | "ready" | "generating" | "offline" | "error";
const examples = ["Dzień dobry! Witaj w lokalnym studiu syntezy mowy.", "Zażółć gęślą jaźń. Później pójdę do źródła."];

function App() {
  const [mode, setMode] = useState<Mode>("tts");
  const [text, setText] = useState("");
  const [voices, setVoices] = useState<string[]>([]);
  const [voice, setVoice] = useState("");
  const [sourcePath, setSourcePath] = useState("");
  const [status, setStatus] = useState<Status>(window.tts ? "loading" : "offline");
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [outputName, setOutputName] = useState("");
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const ready = status === "ready";
  const charsLeft = 1000 - text.length;
  const sourceName = sourcePath.split(/[\\/]/).pop() ?? "";
  const statusLabel = useMemo(() => {
    if (status === "loading") return mode === "tts" ? "Ładowanie modelu VoxCPM" : "Przygotowywanie konwertera";
    if (status === "generating") return mode === "tts" ? "Generuję mowę" : "Konwertuję nagranie";
    if (status === "offline") return "Uruchom jako aplikację desktopową";
    if (status === "error") return "Problem z modelem";
    return mode === "tts" ? "VoxCPM gotowy" : "Gotowy do konwersji";
  }, [mode, status]);

  async function refreshVoices() {
    const items = await window.tts?.getVoices() ?? [];
    setVoices(items);
    setVoice((current) => items.includes(current) ? current : (items[0] ?? ""));
  }

  useEffect(() => {
    if (!window.tts) return;
    const unsubscribe = window.tts.onStatus((next) => setStatus(next as Status));
    setStatus("loading");
    void window.tts.setMode(mode).then((next) => setStatus(next as Status)).catch((cause) => {
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "Nie udało się zmienić trybu.");
    });
    void refreshVoices();
    return unsubscribe;
  }, [mode]);

  function changeMode(nextMode: Mode) {
    if (nextMode === mode || status === "generating") return;
    setError("");
    setStatus("loading");
    setMode(nextMode);
  }

  function clearResult() {
    setAudioUrl((old) => { if (old) URL.revokeObjectURL(old); return ""; });
    setOutputName("");
    setPlaying(false);
  }

  async function loadResult(outputPath: string) {
    const bytes = await window.tts!.readAudio(outputPath);
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
    setAudioUrl((old) => { if (old) URL.revokeObjectURL(old); return url; });
    setOutputName(outputPath.split(/[\\/]/).pop() ?? "nagranie.wav");
  }

  async function generateTts() {
    if (!window.tts || !text.trim() || !ready) return;
    setError("");
    clearResult();
    try {
      const result = await window.tts.generate({ text: text.trim(), voicePath: voice || undefined });
      await loadResult(result.outputPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nie udało się wygenerować nagrania.");
      setStatus("ready");
    }
  }

  async function chooseSource() {
    if (!window.tts) return;
    const selected = await window.tts.selectSource();
    if (selected) setSourcePath(selected);
  }

  async function convertVoice() {
    if (!window.tts || !sourcePath || !voice || !ready) return;
    setError("");
    clearResult();
    try {
      const result = await window.tts.convert({ sourcePath, voicePath: voice });
      await loadResult(result.outputPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nie udało się przekonwertować nagrania.");
      setStatus("ready");
    }
  }

  async function togglePlay() {
    const player = audioRef.current;
    if (!player || !audioUrl) return;
    if (player.paused) { await player.play(); setPlaying(true); }
    else { player.pause(); setPlaying(false); }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Głos — strona główna"><span className="brand-mark"><AudioLines size={18} /></span><span>głos<span className="brand-dot">.</span></span></a>
        <div className="topbar-right"><span className={`model-status ${status}`}><i />{statusLabel}</span></div>
      </header>

      <section className={`workspace ${mode === "tts" ? "tts-workspace" : ""}`} id="home">
        <div className="intro">
          <div className="eyebrow"><span className="eyebrow-line" />LOKALNE STUDIO MOWY</div>
          <h1>{mode === "tts" ? <>Tekst, który<br/><em>zabrzmi</em> naturalnie.</> : <>To samo wykonanie.<br/><em>Inny głos.</em></>}</h1>
          <p>{mode === "tts" ? "Wpisz tekst i wygeneruj mowę lokalnie z VoxCPM." : "Zmień głos w istniejącym nagraniu, zachowując jego wypowiedź."}</p>
        </div>

        <div className="mode-switch" role="tablist" aria-label="Wybierz sposób przetwarzania">
          <button role="tab" aria-selected={mode === "tts"} className={mode === "tts" ? "active" : ""} disabled={status === "generating"} onClick={() => changeMode("tts")}><Sparkles size={15}/> TTS</button>
          <button role="tab" aria-selected={mode === "seedvc"} className={mode === "seedvc" ? "active" : ""} disabled={status === "generating"} onClick={() => changeMode("seedvc")}><AudioWaveform size={15}/> Seed-VC</button>
        </div>

        {mode === "tts" ? <>
          <section className="composer card">
            <div className="section-heading"><div className="step-number">01</div><div><h2>Twój tekst</h2><p>Co chcesz zamienić na mowę?</p></div><button className="text-action" onClick={() => setText("")}>Wyczyść</button></div>
            <div className="text-area-wrap"><textarea maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} placeholder="Wpisz lub wklej tekst tutaj…" aria-label="Tekst do wygenerowania"/><div className="text-area-bottom"><span className="text-hint"><Sparkles size={13}/> Naturalna intonacja, polski język</span><span className={charsLeft < 100 ? "counter low" : "counter"}>{text.length} / 1 000</span></div></div>
            {!text && <div className="examples"><span>Możesz zacząć od</span>{examples.map((example) => <button key={example} onClick={() => setText(example)}>{example}<span>↗</span></button>)}</div>}
          </section>
          <div className="lower-grid">
            <section className="voice-card card"><div className="section-heading compact"><div className="step-number">02</div><div><h2>Wybierz głos</h2><p>Opcjonalna próbka z folderu voices</p></div></div><label className="select-wrap"><span className="voice-avatar"><Mic2 size={18}/></span><select aria-label="Wybór głosu" value={voice} onChange={(event) => setVoice(event.target.value)}><option value="">Głos domyślny VoxCPM</option>{voices.map((item) => <option key={item} value={item}>{item.split(/[\\/]/).pop()}</option>)}</select><ChevronDown size={16}/></label><div className="voice-actions"><button className="add-voice" onClick={() => void window.tts?.revealVoices()}><FolderOpen size={13}/> Otwórz folder próbek</button><button className="add-voice refresh-voices" onClick={() => void refreshVoices()}><RefreshCw size={13}/> Odśwież</button></div></section>
            <section className="generate-card"><div className="generate-copy"><div className="generate-icon"><WandSparkles size={18}/></div><div><h2>Gotowe na głos?</h2><p>Wynik zapisze się jako plik WAV.</p></div></div><button className="generate-button" disabled={!ready || !text.trim()} onClick={() => void generateTts()}>{status === "generating" ? <><span className="spinner"/> Generuję…</> : <><AudioWaveform size={17}/> Generuj mowę</>}</button><div className="privacy-note"><span><Check size={12}/></span> Generowanie odbywa się lokalnie</div></section>
          </div>
        </> : <>
          <section className="card conversion-card">
            <div className="section-heading"><div className="step-number">01</div><div><h2>Nagranie źródłowe</h2><p>Wybierz plik, którego wypowiedź chcesz zachować.</p></div></div>
            <button className={`source-picker ${sourcePath ? "has-file" : ""}`} onClick={() => void chooseSource()}><span className="picker-icon">{sourcePath ? <FileAudio2 size={19}/> : <Upload size={19}/>}</span><span className="picker-text"><strong>{sourcePath ? sourceName : "Wybierz nagranie audio"}</strong><small>{sourcePath ? "Kliknij, aby wybrać inny plik" : "WAV, FLAC, MP3, M4A, OPUS lub OGG"}</small></span><span className="picker-action">Przeglądaj</span></button>
          </section>
          <section className="card target-card">
            <div className="section-heading"><div className="step-number">02</div><div><h2>Głos docelowy</h2><p>Wybierz czystą próbkę jednego rozmówcy.</p></div></div>
            <label className="select-wrap"><span className="voice-avatar"><Mic2 size={18}/></span><select aria-label="Wybór głosu docelowego" value={voice} onChange={(event) => setVoice(event.target.value)}><option value="">Wybierz próbkę głosu…</option>{voices.map((item) => <option key={item} value={item}>{item.split(/[\\/]/).pop()}</option>)}</select><ChevronDown size={16}/></label>
            <div className="voice-actions"><button className="add-voice" onClick={() => void window.tts?.revealVoices()}><FolderOpen size={13}/> Otwórz folder próbek</button><button className="add-voice refresh-voices" onClick={() => void refreshVoices()}><RefreshCw size={13}/> Odśwież listę</button></div>
          </section>
          <section className="generate-card conversion-action"><div className="generate-copy"><div className="generate-icon"><WandSparkles size={18}/></div><div><h2>Gotowe do zmiany głosu?</h2><p>Seed-VC przetworzy audio bez generowania nowego tekstu.</p></div></div><button className="generate-button" disabled={!ready || !sourcePath || !voice} onClick={() => void convertVoice()}>{status === "generating" ? <><span className="spinner"/> Konwertuję…</> : <><AudioWaveform size={17}/> Konwertuj nagranie</>}</button><div className="privacy-note"><span><Check size={12}/></span> Pliki są przetwarzane lokalnie</div></section>
        </>}

        {error && <div className="error-banner" role="alert">{error}</div>}
        {audioUrl && <section className="result-card card"><div className="result-icon"><AudioLines size={19}/></div><div className="result-info"><span className="result-label">GOTOWE NAGRANIE</span><strong>{outputName}</strong><span className="result-location">Zapisano w TTSService\outputs</span></div><audio ref={audioRef} src={audioUrl} onEnded={() => setPlaying(false)}/><button className="play-button" onClick={() => void togglePlay()} aria-label={playing ? "Pauza" : "Odtwórz"}>{playing ? <Pause size={17} fill="currentColor"/> : <Play size={17} fill="currentColor"/>}</button><button className="icon-button folder-button" onClick={() => void window.tts?.revealOutput()} title="Otwórz folder z nagraniem" aria-label="Otwórz folder z nagraniem"><FolderOpen size={18}/></button></section>}
        <footer><span>{mode === "tts" ? "TEKST → MOWA · VOXCPM" : "GŁOS → GŁOS · SEED-VC"}</span><span>{mode === "tts" ? "Model lokalny VoxCPM" : "Próbka docelowa: jeden rozmówca"}</span></footer>
      </section>
    </main>
  );
}

export default App;
