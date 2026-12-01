# TTSClient

Desktopowy klient React + TypeScript/Electron z przełącznikiem dwóch lokalnych trybów:

- **TTS** — generuje WAV z wpisanego tekstu przez VoxCPM. Opcjonalnie można wybrać próbkę głosu.
- **Seed-VC** — zmienia barwę głosu w istniejącym nagraniu, bez generowania tekstu od nowa.

Interfejs wybiera tylko jeden model na raz, aby zwalniać pamięć GPU przy zmianie trybu.

## Uruchomienie

Zależności npm i środowisko Seed-VC są instalowane osobno. VoxCPM używa istniejącego `TTSService/.venv`.

```powershell
cd TTSClient
npm install
./setup_seedvc.ps1
npm run dev
```

`setup_seedvc.ps1` tworzy `TTSService/.vc-venv` i instaluje PyTorch CUDA oraz zależności Seed-VC, bez modyfikowania `.venv` VoxCPM. Pierwsza konwersja Seed-VC pobiera wagi modelu.

## Pliki audio

Próbki głosu obu trybów umieszczaj w `TTSService/voices`. Seed-VC akceptuje WAV, FLAC, MP3, M4A, OPUS i OGG; TTS VoxCPM działa z próbką referencyjną lub bez niej. Wyniki obu trybów trafiają do `TTSService/outputs`.

Seed-VC i VoxCPM działają lokalnie. Przy przejściu na Seed-VC proces VoxCPM jest zamykany, by zwolnić pamięć GPU. VoxCPM zostaje załadowany, gdy aktywny jest tryb TTS; Seed-VC uruchamia się na czas konwersji i zamyka po jej zakończeniu.
