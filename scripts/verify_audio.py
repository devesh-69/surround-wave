#!/usr/bin/env python3
"""
Phase 4: End-to-End Audio Quality & Pipeline Verification Script.
Tests the Surround Wave backend against all tracks in Sample Music/.
"""
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
SAMPLE_DIR = ROOT / "Sample Music"
OUT_VERIFY_DIR = ROOT / "backend" / "workspace" / "_verify_outputs"
OUT_VERIFY_DIR.mkdir(parents=True, exist_ok=True)
API = "http://127.0.0.1:8000/api"


def http_json(url: str, data: dict | None = None, method: str = "GET") -> dict:
    body = json.dumps(data).encode() if data is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode())


def upload_file(path: Path) -> dict:
    res = subprocess.run(
        ["curl", "-sS", "-f", "-F", f"file=@{path}", f"{API}/upload"],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(res.stdout)


def poll_job(job_id: str, label: str) -> dict:
    while True:
        job = http_json(f"{API}/jobs/{job_id}")
        if job["status"] == "completed":
            print(f"  [OK] {label}: {job['message']}")
            return job
        if job["status"] == "failed":
            raise RuntimeError(f"{label} failed: {job.get('error')}")
        time.sleep(1.0)


def check_flac_quality(out_flac: Path, orig_sr: int, orig_dur: float, expected_channels: int):
    # 1. ffprobe check
    probe = subprocess.run(
        [
            "ffprobe", "-v", "error", "-print_format", "json",
            "-show_streams", str(out_flac),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    streams = json.loads(probe.stdout)["streams"]
    aud = next(s for s in streams if s["codec_type"] == "audio")
    has_art = any(s["codec_type"] == "video" for s in streams)

    assert aud["codec_name"] == "flac", f"Expected flac, got {aud['codec_name']}"
    assert int(aud["sample_rate"]) == orig_sr, f"SR mismatch: {aud['sample_rate']} != {orig_sr}"
    assert int(aud["channels"]) == expected_channels, f"Channels mismatch: {aud['channels']} != {expected_channels}"
    assert int(aud.get("bits_per_raw_sample", 0)) == 24, f"Expected 24-bit, got {aud.get('bits_per_raw_sample')}"
    dur = float(aud["duration"])
    assert abs(dur - orig_dur) < 0.25, f"Duration mismatch: {dur} vs {orig_dur}"

    # 2. Signal integrity check
    data, sr = sf.read(str(out_flac), dtype="float32", always_2d=True)
    assert np.all(np.isfinite(data)), "Found NaN or Inf in output audio!"
    peak = float(np.max(np.abs(data)))
    rms = float(np.sqrt(np.mean(data ** 2)))
    dc_offset = float(np.max(np.abs(np.mean(data, axis=0))))

    assert peak <= 0.99, f"Clipping detected! Peak={peak}"
    assert rms > 0.01, f"Audio too quiet / silent! RMS={rms}"
    assert dc_offset < 1e-3, f"DC offset too high: {dc_offset}"

    print(
        f"  [VERIFIED] {out_flac.name}: {sr}Hz, 24-bit, {data.shape[1]}ch, "
        f"dur={dur:.2f}s, peak={peak:.4f}, rms={rms:.4f}, dc={dc_offset:.6f}, cover_art={has_art}"
    )


def main():
    health = http_json(f"{API}/health")
    print("Backend health:", health)
    assert health["hrtf_ready"], "SOFA HRTF file missing!"

    presets = http_json(f"{API}/presets")
    samples = sorted(SAMPLE_DIR.glob("*.flac"))
    assert samples, f"No sample FLAC files found in {SAMPLE_DIR}"

    for idx, sample in enumerate(samples):
        print(f"\n=== Testing [{idx+1}/{len(samples)}]: {sample.name} ===")
        info = upload_file(sample)
        print(f"  Uploaded track_id={info['track_id']} ({info['sample_rate']}Hz, {info['bit_depth']}-bit, {info['duration']:.1f}s)")

        sep_job = http_json(f"{API}/tracks/{info['track_id']}/separate", data={}, method="POST")
        poll_job(sep_job["job_id"], "Stem Separation")

        # Render Binaural 3D FLAC (using orbit_3d on first, live_concert on others)
        preset_key = "orbit_3d" if idx == 0 else "live_concert"
        p = presets[preset_key]
        render_req = {
            "stems": p["stems"],
            "room_type": p["room_type"],
            "reverb_wet": p["reverb_wet"],
            "output_format": "binaural_flac",
        }
        ren_job = http_json(f"{API}/tracks/{info['track_id']}/render", data=render_req, method="POST")
        done_ren = poll_job(ren_job["job_id"], f"Render Binaural 3D ({preset_key})")

        out_path = OUT_VERIFY_DIR / done_ren["output_filename"]
        urllib.request.urlretrieve(f"{API}/download/{ren_job['job_id']}", out_path)
        check_flac_quality(out_path, info["sample_rate"], info["duration"], 2)

        # Also test 5.1 Surround FLAC on the first track
        if idx == 0:
            render_51 = {**render_req, "output_format": "surround_5_1_flac"}
            ren51_job = http_json(f"{API}/tracks/{info['track_id']}/render", data=render_51, method="POST")
            done_51 = poll_job(ren51_job["job_id"], "Render 5.1 Surround")
            out51_path = OUT_VERIFY_DIR / done_51["output_filename"]
            urllib.request.urlretrieve(f"{API}/download/{ren51_job['job_id']}", out51_path)
            check_flac_quality(out51_path, info["sample_rate"], info["duration"], 6)

    print("\nALL SAMPLE TRACKS VERIFIED WITH ZERO ERRORS OR QUALITY LOSS!")


if __name__ == "__main__":
    main()
