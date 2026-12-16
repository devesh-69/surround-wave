"""
Surround Wave — FastAPI Backend
Author: Devesh Tatkare (https://deveshtatkare.com/)
License: MIT
"""
import json
import math
import shutil
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Dict

from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import numpy as np
from scipy.signal import resample_poly
import soundfile as sf

from app.config import (
    DEFAULT_SOFA_PATH,
    DEVICE,
    HARDWARE,
    INPUT_MUSIC_DIR,
    OUTPUT_MUSIC_DIR,
    PRESETS,
    STEM_NAMES,
    WORKSPACE_DIR,
)
from app.models import AudioInfo, JobStatus, RenderRequest
from app.services.audio_io import (
    decode_to_float32_wav,
    encode_lossless_flac,
    extract_cover_art,
    probe_audio,
)
from app.services.separator import separate_stems
from app.services.spatial_dsp import render_spatial_mix

app = FastAPI(title="Surround Wave API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

EXECUTOR = ThreadPoolExecutor(max_workers=2)
SEPARATE_LOCK = threading.Lock()
JOBS: Dict[str, JobStatus] = {}


def _track_dir(track_id: str) -> Path:
    d = WORKSPACE_DIR / track_id
    if not d.exists():
        raise HTTPException(status_code=404, detail="Track not found")
    return d


def _load_meta(track_dir: Path) -> Dict:
    meta_path = track_dir / "meta.json"
    if not meta_path.exists():
        raise HTTPException(status_code=404, detail="Track metadata not found")
    return json.loads(meta_path.read_text())


def _is_separated(track_dir: Path) -> bool:
    stems_dir = track_dir / "stems"
    return all((stems_dir / f"{name}.wav").exists() for name in STEM_NAMES)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "device": DEVICE,
        "hrtf_ready": DEFAULT_SOFA_PATH.exists(),
        "hardware": HARDWARE,
        "input_dir": str(INPUT_MUSIC_DIR),
        "output_dir": str(OUTPUT_MUSIC_DIR),
    }


@app.get("/api/presets")
def get_presets():
    return PRESETS


@app.post("/api/upload", response_model=AudioInfo)
async def upload_audio(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename")

    ext = Path(file.filename).suffix.lower() or ".flac"
    if ext not in {".flac", ".mp3", ".wav", ".ogg", ".m4a", ".aac", ".opus"}:
        raise HTTPException(status_code=400, detail=f"Unsupported audio format: {ext}")

    track_id = uuid.uuid4().hex[:12]
    track_dir = WORKSPACE_DIR / track_id
    track_dir.mkdir(parents=True, exist_ok=True)
    input_track_dir = INPUT_MUSIC_DIR / track_id
    input_track_dir.mkdir(parents=True, exist_ok=True)

    original_path = input_track_dir / file.filename
    with original_path.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        info = probe_audio(original_path)
    except Exception as exc:
        shutil.rmtree(track_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=f"Invalid audio file: {exc}")

    cover_path = track_dir / "cover.jpg"
    has_cover = False
    if info["has_cover_art"]:
        has_cover = extract_cover_art(original_path, cover_path)

    source_wav = track_dir / "source.wav"
    decode_to_float32_wav(original_path, source_wav)

    meta = {
        "track_id": track_id,
        "filename": file.filename,
        "original_path": str(original_path),
        "sample_rate": info["sample_rate"],
        "channels": info["channels"],
        "bit_depth": info["bit_depth"],
        "duration": info["duration"],
        "has_cover_art": has_cover,
    }
    (track_dir / "meta.json").write_text(json.dumps(meta, indent=2))

    return AudioInfo(**meta, separated=False)


@app.get("/api/tracks/{track_id}", response_model=AudioInfo)
def get_track(track_id: str):
    tdir = _track_dir(track_id)
    meta = _load_meta(tdir)
    return AudioInfo(**meta, separated=_is_separated(tdir))


def _run_separation_job(job_id: str, track_id: str):
    job = JOBS[job_id]
    try:
        job.status = "running"
        job.progress = 0.05
        job.message = "Initializing AI stem separation..."

        tdir = WORKSPACE_DIR / track_id
        source_wav = tdir / "source.wav"
        stems_dir = tdir / "stems"

        def on_prog(p: float, msg: str):
            job.progress = p
            job.message = msg

        with SEPARATE_LOCK:
            separate_stems(source_wav, stems_dir, progress_cb=on_prog)
        job.status = "completed"
        job.progress = 1.0
        job.message = "Stems ready for 3D staging"
    except Exception as exc:
        job.status = "failed"
        job.error = str(exc)
        job.message = f"Separation failed: {exc}"


@app.post("/api/tracks/{track_id}/separate", response_model=JobStatus)
def start_separation(track_id: str):
    tdir = _track_dir(track_id)
    job_id = uuid.uuid4().hex[:12]

    if _is_separated(tdir):
        job = JobStatus(
            job_id=job_id,
            track_id=track_id,
            kind="separate",
            status="completed",
            progress=1.0,
            message="Stems already separated",
        )
        JOBS[job_id] = job
        return job

    job = JobStatus(
        job_id=job_id,
        track_id=track_id,
        kind="separate",
        status="queued",
        progress=0.0,
        message="Queued for Demucs separation",
    )
    JOBS[job_id] = job
    EXECUTOR.submit(_run_separation_job, job_id, track_id)
    return job


def _run_render_job(job_id: str, track_id: str, req: RenderRequest):
    job = JOBS[job_id]
    try:
        job.status = "running"
        job.progress = 0.1
        job.message = "Loading separated stems..."

        tdir = WORKSPACE_DIR / track_id
        meta = _load_meta(tdir)
        target_sr = int(meta["sample_rate"])
        bit_depth = max(24, int(meta.get("bit_depth", 24)))
        stems_dir = tdir / "stems"

        stems_audio: Dict[str, np.ndarray] = {}
        for name in STEM_NAMES:
            stem_path = stems_dir / f"{name}.wav"
            if not stem_path.exists():
                raise FileNotFoundError(f"Missing stem {name}.wav; run separation first")
            data, sr = sf.read(str(stem_path), dtype="float32", always_2d=True)
            if sr != target_sr:
                gcd = math.gcd(target_sr, sr)
                data = resample_poly(data, target_sr // gcd, sr // gcd, axis=0).astype(np.float32)
            stems_audio[name] = data

        job.progress = 0.35
        job.message = "Encoding 3rd-Order Ambisonics & SOFA HRTF spatialization..."

        rendered = render_spatial_mix(stems_audio, target_sr, req)

        job.progress = 0.8
        job.message = "Encoding 24-bit Lossless FLAC..."

        OUTPUT_MUSIC_DIR.mkdir(parents=True, exist_ok=True)
        stem_base = Path(meta["filename"]).stem
        suffix = "5.1_Surround" if req.output_format == "surround_5_1_flac" else "3D_Spatial"
        out_name = f"{stem_base}_{suffix}.flac"
        out_path = OUTPUT_MUSIC_DIR / out_name
        # Avoid overwriting if re-rendering same song with different settings
        if out_path.exists():
            out_name = f"{stem_base}_{suffix}_{job_id[:6]}.flac"
            out_path = OUTPUT_MUSIC_DIR / out_name

        cover_path = tdir / "cover.jpg"
        orig_path = Path(meta["original_path"])

        encode_lossless_flac(
            audio=rendered,
            sample_rate=target_sr,
            output_flac_path=out_path,
            bit_depth=bit_depth,
            source_media_path=orig_path if orig_path.exists() else None,
            cover_path=cover_path if cover_path.exists() else None,
        )

        job.status = "completed"
        job.progress = 1.0
        job.output_filename = out_name
        job.message = "Lossless 3D FLAC ready for download"
    except Exception as exc:
        job.status = "failed"
        job.error = str(exc)
        job.message = f"Render failed: {exc}"


@app.post("/api/tracks/{track_id}/render", response_model=JobStatus)
def start_render(track_id: str, req: RenderRequest):
    tdir = _track_dir(track_id)
    if not _is_separated(tdir):
        raise HTTPException(status_code=400, detail="Track stems must be separated before rendering")

    job_id = uuid.uuid4().hex[:12]
    job = JobStatus(
        job_id=job_id,
        track_id=track_id,
        kind="render",
        status="queued",
        progress=0.0,
        message="Queued for 3D spatial rendering",
    )
    JOBS[job_id] = job
    EXECUTOR.submit(_run_render_job, job_id, track_id, req)
    return job


@app.get("/api/jobs/{job_id}", response_model=JobStatus)
def get_job(job_id: str):
    if job_id not in JOBS:
        raise HTTPException(status_code=404, detail="Job not found")
    return JOBS[job_id]


@app.get("/api/tracks/{track_id}/stems/{stem_name}")
def get_stem_audio(track_id: str, stem_name: str):
    if stem_name not in STEM_NAMES:
        raise HTTPException(status_code=400, detail="Invalid stem name")
    tdir = _track_dir(track_id)
    stem_path = tdir / "stems" / f"{stem_name}.wav"
    if not stem_path.exists():
        raise HTTPException(status_code=404, detail="Stem not separated yet")
    return FileResponse(str(stem_path), media_type="audio/wav", filename=f"{stem_name}.wav")


@app.get("/api/tracks/{track_id}/original")
def get_original_audio(track_id: str):
    tdir = _track_dir(track_id)
    source_wav = tdir / "source.wav"
    if not source_wav.exists():
        raise HTTPException(status_code=404, detail="Source audio not found")
    return FileResponse(str(source_wav), media_type="audio/wav", filename="original.wav")


@app.get("/api/tracks/{track_id}/cover")
def get_cover_art(track_id: str):
    tdir = _track_dir(track_id)
    cover_path = tdir / "cover.jpg"
    if not cover_path.exists():
        raise HTTPException(status_code=404, detail="No cover art")
    return FileResponse(str(cover_path), media_type="image/jpeg")


@app.get("/api/download/{job_id}")
def download_render(job_id: str):
    if job_id not in JOBS:
        raise HTTPException(status_code=404, detail="Job not found")
    job = JOBS[job_id]
    if job.status != "completed" or not job.output_filename:
        raise HTTPException(status_code=400, detail="Render not completed yet")
    out_path = OUTPUT_MUSIC_DIR / job.output_filename
    if not out_path.exists():
        raise HTTPException(status_code=404, detail="Rendered file missing")
    return FileResponse(
        str(out_path),
        media_type="audio/flac",
        filename=job.output_filename,
    )
