<div align="center">

# Surround Wave

**Turn any FLAC, MP3, or WAV song into true 3D surround sound — locally, for free, and in lossless 24-bit FLAC.**

[![License: MIT](https://img.shields.io/badge/License-MIT-d97706.svg)](LICENSE)
[![Python 3.11–3.13](https://img.shields.io/badge/Python-3.11--3.13-0284c7.svg)](https://www.python.org/)
[![React + Three.js](https://img.shields.io/badge/UI-React%20%2B%20Three.js-18181b.svg)](frontend/)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20Windows-059669.svg)](#quick-start)

<br/><br/>

<img src="docs/screenshots/surround-wave-3d-spatial-audio-studio.png" alt="Surround Wave — AI 3D Surround Sound & Lossless 24-bit FLAC Studio UI in Harmonic Pulse Daylight Theme" width="100%" />

</div>

---

## Why Surround Wave?

If you have ever searched for *"convert song to 3D surround sound"* or *"8D audio converter"*, you have probably noticed that most online tools and YouTube 8D tracks use a simple trick: they take the entire mixed song and pan the volume left and right with heavy reverb. That makes the whole band spin around like one speaker, weakens the bass, and exports compressed audio.

**Surround Wave** takes a studio-grade approach right on your own computer:

1. **Separates the song into real instruments first** using Meta's **Demucs (`htdemucs`)** AI model (**Vocals, Drums, Bass, and Instruments**).
2. **Protects the punch of your music** using a Dolby Atmos-inspired **"Front Spine"**: sub-bass and kick transients stay phase-pure and centered so the track hits just as hard as the original master.
3. **Places and moves vocals & instruments in 360° 3D space** using sample-accurate Interaural Time Difference (ITD), smooth head-shadowing (ILD), front/back cues, and pre-delayed virtual room acoustics.
4. **Exports true lossless 24-bit FLAC** (binaural stereo for headphones, or discrete **5.1 Surround FLAC** for home theater speakers), preserving original sample rate, tags, and album cover art.

---

## Key Features

- **Interactive 3D Soundstage:** Drag glowing instrument orbs around your head in real time (Three.js + Web Audio HRTF) or choose from curated presets (*Live Concert Hall*, *3D Orbit*, *Intimate Studio*, *Immersion Dome*).
- **Instant A/B Comparison:** Switch live between **Original Stereo (A)** and **3D Spatial Active (B)** to hear the exact difference without losing your place.
- **Custom Brand Kits & Harmonic Visualizer:** Daylight-friendly studio themes (*Harmonic Pulse*, *Deep Resonance*, *Analog Vinyl*, *Sub-Bass Precision*) paired with a real-time harmonic wave visualizer.
- **Hardware-Aware Performance:** Automatically detects NVIDIA CUDA GPUs (with low-VRAM segment tuning for 4 GB cards) or optimizes multi-core CPU threads.
- **100% Free, Private & Offline:** No cloud uploads, no subscriptions, no watermarks. Your input files stay in `input_music/` and your finished 3D tracks are saved cleanly to `output_music/`.

---

## Quick Start

### Prerequisites
- **Python 3.11 – 3.13**
- **Node.js 18+ & npm**
- **FFmpeg & FFprobe**
  - **Fedora / Linux:** `sudo dnf install ffmpeg`
  - **Windows:** `winget install Gyan.FFmpeg`

### 1. Preflight Check & Setup
```bash
git clone https://github.com/devesh-69/surround-wave.git
cd surround-wave
python3 setup.py
```
`setup.py` checks what is already installed on your system (CPU, RAM, GPU, FFmpeg, Python packages, Node modules, SOFA HRTF dataset) and asks for your permission before installing anything missing.

### 2. Launch the Studio
- **Linux / Fedora:** `./start.sh`
- **Windows:** Double-click `start.bat` (or run `start.bat` from Command Prompt)

Open **http://127.0.0.1:5173** in your browser with headphones on, drop any `.flac`, `.mp3`, or `.wav` file, and export your 3D track.

---

## Architecture

```text
surround-wave/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI server, uploads & render jobs
│   │   ├── config.py            # Hardware detection, presets & hygienic paths
│   │   ├── models.py            # Pydantic request/response schemas
│   │   └── services/
│   │       ├── separator.py     # Demucs AI 4-stem separation
│   │       ├── spatial_dsp.py   # Front-Spine + ITD/ILD 3D engine & limiter
│   │       ├── ambisonics.py    # 3rd-Order Ambisonics 5.1 surround decoder
│   │       ├── hrtf.py          # SOFA HRTF loader & Diffuse-Field EQ
│   │       └── audio_io.py      # FFmpeg 24-bit lossless FLAC & cover art I/O
│   └── requirements.txt
├── frontend/                    # React + TypeScript + Vite + Three.js UI
├── scripts/
│   └── verify_audio.py          # Automated FLAC & signal integrity checker
├── setup.py                     # Cross-platform preflight & installer
├── start.sh                     # Linux / Fedora launcher
└── start.bat                    # Windows launcher
```

---

## Contributing

Contributions, bug reports, and DSP ideas are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

---

## Author

Built by **Devesh Tatkare**

- Website: [deveshtatkare.com](https://deveshtatkare.com/)
- GitHub: [@devesh-69](https://github.com/devesh-69)
- LinkedIn: [linkedin.com/in/deveshtatkare](https://www.linkedin.com/in/deveshtatkare)
- Email: [devesh@deveshtatkare.com](mailto:devesh@deveshtatkare.com)

---

## License

Licensed under the [MIT License](LICENSE) — free to use, modify, and share.
