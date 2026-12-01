"""Persistent local VoxCPM worker. Communicates with Electron through JSON lines."""
from __future__ import annotations

import json
import os
import sys
import time
import traceback
from pathlib import Path


def send(message: dict) -> None:
    sys.stdout.write(json.dumps(message, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main() -> None:
    # Electron writes UTF-8 JSON to this pipe; force the same encoding on Windows.
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        import soundfile as sf
        from voxcpm import VoxCPM
    except Exception as exc:
        send({"type": "error", "message": f"Brakuje VoxCPM lub soundfile w TTSService/.venv: {exc}"})
        return

    model_path = os.environ.get("VOXCPM_MODEL_PATH", "openbmb/VoxCPM2")
    try:
        model = VoxCPM.from_pretrained(
            model_path,
            load_denoiser=False,
            device=os.environ.get("VOXCPM_DEVICE", "auto"),
        )
        send({"type": "ready"})
    except Exception as exc:
        send({"type": "error", "message": f"Nie udało się załadować modelu '{model_path}': {exc}"})
        traceback.print_exc(file=sys.stderr)
        return

    output_dir = Path(os.environ.get("TTS_OUTPUT_DIR", "outputs"))
    output_dir.mkdir(parents=True, exist_ok=True)
    for line in sys.stdin:
        try:
            command = json.loads(line)
            if command.get("type") == "shutdown":
                break
            text = str(command.get("text", "")).strip()
            if not text:
                send({"type": "error", "id": command.get("id"), "message": "Wpisz tekst do przeczytania."})
                continue
            output_path = output_dir / f"tts_{time.strftime('%Y%m%d_%H%M%S')}_{command.get('id', 0)}.wav"
            kwargs = {"text": text}
            voice_path = command.get("voicePath")
            if voice_path:
                kwargs["reference_wav_path"] = voice_path
            audio = model.generate(**kwargs)
            sf.write(str(output_path), audio, model.tts_model.sample_rate)
            send({"type": "complete", "id": command.get("id"), "path": str(output_path)})
        except Exception as exc:
            traceback.print_exc(file=sys.stderr)
            send({"type": "error", "id": command.get("id"), "message": str(exc)})


if __name__ == "__main__":
    main()
