# Phase 2: Architecture, Resource Plan & Task Checklist — Surround Wave

## 1. Clean Project Structure

```text
Surround Wave/
├── Sample Music/                  # User-provided sample FLAC tracks
├── docs/
│   ├── PHASE1_RESEARCH.md         # Research & prior art analysis
│   └── PHASE2_PLAN.md             # Architecture, API & implementation checklist
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                # FastAPI entrypoint, CORS, static/media serving
│   │   ├── config.py              # Paths, sample rates, presets, GPU detection
│   │   ├── models.py              # Pydantic schemas (StemConfig, RenderRequest, JobStatus)
│   │   ├── services/
│   │   │   ├── separator.py       # Demucs stem separation + progress tracking
│   │   │   ├── hrtf.py            # SOFA HRTF loader + 26-node Lebedev virtual speaker array
│   │   │   ├── ambisonics.py      # 3rd-Order Ambisonics (ACN/SN3D) encoder & binaural decoder
│   │   │   ├── spatial_dsp.py     # Trajectory generator, distance/air filter, room reverb, limiter
│   │   │   └── audio_io.py        # FFmpeg lossless decode/encode, metadata & cover art preservation
│   ├── assets/
│   │   └── hrtf/                  # Local .sofa HRTF dataset (MIT KEMAR / SADIE II)
│   ├── workspace/                 # Uploaded tracks, separated stems, rendered FLAC outputs
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── src/
│       ├── App.tsx
│       ├── types.ts
│       ├── api/client.ts          # Backend REST client
│       ├── audio/
│       │   └── SpatialEngine.ts   # Real-time Web Audio API HRTF PannerNode + ConvolverNode engine
│       └── components/
│           ├── Stage3D.tsx        # Interactive Three.js 3D soundstage with draggable/orbiting stems
│           ├── TransportBar.tsx   # Play/Pause, scrub timeline, master volume, A/B bypass
│           ├── StemControls.tsx   # Per-stem azimuth, elevation, distance, motion, gain, mute/solo
│           └── PresetSelector.tsx # Live Concert, 3D Orbit, Intimate Studio, Deep Immersion, etc.
└── scripts/
    └── verify_audio.py            # Automated Phase 4 quality & integrity verification script
```

---

## 2. Chunked Implementation Checklist

### Chunk 1: Environment & Resources
- [ ] Create Python 3.13 virtual environment (`backend/.venv`)
- [ ] Install PyTorch (CUDA), `demucs`, `fastapi`, `uvicorn`, `numpy`, `scipy`, `soundfile`, `sofar`, `python-multipart`
- [ ] Download & verify free MIT KEMAR `.sofa` HRTF dataset into `backend/assets/hrtf/`
- [ ] Scaffold React + Vite + TypeScript + Tailwind + Three.js frontend

### Chunk 2: Audio I/O & Stem Separation (`backend/app/services/`)
- [ ] `audio_io.py`: Probe input audio (`ffprobe`), extract cover art & metadata, decode to 32-bit float WAV at native sample rate, encode 24-bit Lossless FLAC with preserved metadata/cover art
- [ ] `separator.py`: Async/background Demucs (`htdemucs`) stem separation with CUDA acceleration, caching by file hash so re-renders are instant

### Chunk 3: Studio-Grade 3D Spatial DSP (`hrtf.py`, `ambisonics.py`, `spatial_dsp.py`)
- [ ] `hrtf.py`: Load `.sofa` HRIRs, resample cleanly to target sample rate (`48000 Hz` etc.), build 26-point spherical virtual speaker decoder matrix
- [ ] `ambisonics.py`: 3rd-Order Ambisonics (16-channel ACN/SN3D) continuous sample-by-sample encoder + pre-convolved virtual speaker binaural decoder (zero clicks/zipper noise)
- [ ] `spatial_dsp.py`:
  - Motion trajectories: `static`, `orbit_cw`, `orbit_ccw`, `pendulum`, `figure8`
  - Distance attenuation + gentle air-absorption low-pass filter
  - Smooth algorithmic/FDN concert-hall & studio room reverb (zero metallic ringing)
  - True-peak lookahead soft limiter (`-1.0 dBFS` ceiling) + DC-offset removal

### Chunk 4: FastAPI Backend (`main.py`, `models.py`, `config.py`)
- [ ] `POST /api/upload` — Upload FLAC/MP3/WAV, return `track_id` & audio info
- [ ] `POST /api/separate/{track_id}` — Start Demucs separation job
- [ ] `GET /api/jobs/{job_id}` — Poll separation/render progress
- [ ] `GET /api/tracks/{track_id}/stems/{stem}` — Stream separated stem WAV/FLAC for browser Web Audio preview
- [ ] `POST /api/render/{track_id}` — Render full 3D spatialized 24-bit Lossless FLAC (or 5.1 Surround FLAC)
- [ ] `GET /api/download/{job_id}` — Download rendered `.flac` file

### Chunk 5: Interactive 3D Web App (`frontend/`)
- [ ] `SpatialEngine.ts`: Multi-stem synchronized Web Audio API `PannerNode` (`panningModel: 'HRTF'`) + real-time motion animation + impulse-response room reverb + A/B original bypass
- [ ] `Stage3D.tsx`: Three.js 3D room/stage with listener head at origin, glowing color-coded orbs for Vocals, Drums, Bass, Other, orbit trails, and mouse drag positioning
- [ ] `StemControls.tsx`, `PresetSelector.tsx`, `TransportBar.tsx`, `App.tsx`: Sleek dark studio UI

### Chunk 6: Phase 4 & 5 Verification
- [ ] Run end-to-end tests on all 3 tracks in `Sample Music/`
- [ ] Verify zero clipping, zero NaNs/Infs, zero clicks/discontinuities, lossless 24-bit/48kHz FLAC output, metadata & cover art preserved
- [ ] Bug hunt & UI/API polish
