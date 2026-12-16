# Phase 1: Research & Technical Analysis — Surround Wave

## 1. Did Anyone Build This Before? (Prior Art)

Yes — several open-source projects attempt "8D" or spatial audio conversion, falling into three categories:

| Project / Tool | Approach | Limitations |
|---|---|---|
| **YouTube "8D Audio" & basic scripts** (`8D-Audio-Generator`, `audio-4d-conv`) | Applies a slow sine-wave LFO volume panner + generic stereo reverb to the **entire mixed track** (`pydub` / `ffmpeg apulsator`). | Whole band spins together like a single point; bass/kick loses punch when panned; no true front/back or height perception; often clips or exports lossy MP3. |
| **Stem + Panning prototypes** (`Demucs` + `pydub` scripts) | Splits track into 4 stems with Demucs, keeps bass/drums centered, pans vocals/other left-right. | Still uses simple **amplitude panning** (ILD only) — sounds move *inside* the head left-to-right rather than *outside* the head in 3D space. |
| **Multichannel / SOFA converters** (`binauralconv`, `Binamix`, `spaudiopy`, `ffmpeg sofalizer`) | Uses real **HRTF SOFA** datasets to render 5.1/7.1 or static objects to binaural stereo. | Command-line / research-only; no AI stem separation from stereo music; no interactive 3D stage UI to place or animate instruments. |

**Gap Identified:** No free, local, end-to-end tool combines **AI stem separation + interactive 3D stage UI (real-time Web Audio HRTF preview) + click-free Ambisonic/SOFA HRTF offline rendering + lossless 24-bit FLAC export with metadata/cover art preservation**.

---

## 2. How We Can Make Surround Wave Dramatically Better

1. **AI Stem Separation (`htdemucs` / `htdemucs_ft`)**
   - Separates any stereo FLAC/MP3/WAV into **Vocals, Drums, Bass, and Other (guitars, synths, keys)**.
   - Each stem gets its own 3D coordinates `(azimuth, elevation, distance)` and optional motion path (Static, Orbit, Figure-8, Pendulum).
   - Bass remains anchored/sub-centered (or gently grounded) to preserve weight and prevent phase muddiness.

2. **True 3D Binaural Rendering via 3rd-Order Ambisonics + SOFA HRTF**
   - **Why Ambisonics + SOFA instead of naive HRIR switching?**
     - Switching HRIR filters frame-by-frame as a sound moves causes **zipper noise, clicks, and phase discontinuities**.
     - Encoding each stem's trajectory `(az(t), el(t))` into **3rd-Order Ambisonics (16 channels, ACN/SN3D)** uses smooth, continuous spherical harmonic gains sample-by-sample (**zero clicks, zero zipper noise**).
     - Decoding the 16-channel Ambisonic soundfield through a **virtual 26-speaker Lebedev/spherical rig convolved with a real `.sofa` HRTF dataset** (MIT KEMAR / SADIE II) produces natural **front, back, above, below, and out-of-head** localization.

3. **Virtual Live Room Acoustics & Distance Modeling**
   - Distance attenuation ($1/r$ roll-off clamped safely), subtle high-frequency air absorption at larger distances, and a **clean stereo/Ambisonic room reverb** (early reflections + smooth tail) so instruments sound like they are in a live concert hall or studio.

4. **Lossless, Glitch-Free Audio Engineering**
   - Internal processing in **32-bit / 64-bit floating point** at the source's native sample rate (e.g., 48 kHz).
   - **Peak & True-Peak Headroom Protection** (smooth lookahead limiter / gain normalization) so summing spatialized stems + reverb never clips above `0 dBFS`.
   - Export to **24-bit Lossless FLAC** (preserving original sample rate, tags, and embedded cover art via `ffmpeg`), plus optional **5.1 Surround FLAC** export for home theater systems.

5. **Interactive 3D Stage Web App (Better than Tkinter)**
   - **Frontend:** React + Vite + Three.js (interactive 3D stage with listener head in the center and draggable/animated glowing stem orbs) + **Web Audio API (`PannerNode` with `panningModel = 'HRTF'`)** for instant, real-time 3D preview in the browser.
   - **Backend:** Python FastAPI server running locally, using CUDA GPU (`GTX 1650`) for fast Demucs stem separation and SciPy/NumPy/SOFA/FFmpeg for studio-grade FLAC rendering.

---

## 3. Verified Free & Local Tech Stack

| Layer | Technology | License / Cost | Role |
|---|---|---|---|
| **Backend API** | Python 3.13 + FastAPI + Uvicorn | Free / MIT | Local HTTP server, job management, file streaming |
| **Stem Separation** | Meta `demucs` (`htdemucs`) on PyTorch + CUDA | Free / MIT | 4-stem separation (Vocals, Drums, Bass, Other) |
| **HRTF Dataset** | MIT KEMAR / SADIE II `.sofa` + `sofar` (or `h5py`/`netCDF4`) | Free / Open | Real human/mannequin Head-Related Impulse Responses |
| **Spatial DSP** | `numpy` + `scipy.signal.fftconvolve` + `soundfile` | Free / BSD | 3rd-Order Ambisonics encoder/decoder, HRIR convolution, reverb, limiter |
| **Audio I/O & Tags** | `ffmpeg` 9.0.2 (system binary) | Free / LGPL-GPL | Decode any format (FLAC/MP3/WAV/AAC), encode 24-bit FLAC with cover art |
| **Frontend UI** | React + TypeScript + Vite + Three.js + Tailwind CSS | Free / MIT | Interactive 3D soundstage, real-time Web Audio HRTF preview, presets |

---

## 4. Target Quality Guarantees
- **Zero broken sound / clicks / pops:** Continuous sample-accurate Ambisonic encoding + overlap-free FFT convolution + DC-offset removal + fade-in/out safety.
- **Zero quality loss on FLAC:** Native sample rate preserved (e.g., 48,000 Hz), 32-bit float internal DSP, 24-bit FLAC output.
- **100% Free & Local:** No cloud APIs, no subscriptions, runs entirely on `localhost`.
