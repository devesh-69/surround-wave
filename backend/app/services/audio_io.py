import json
import subprocess
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np
import soundfile as sf


def probe_audio(path: Path) -> Dict[str, Any]:
    """Probe audio stream metadata and cover art presence via ffprobe."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)

    audio_stream = next(
        (s for s in data.get("streams", []) if s.get("codec_type") == "audio"),
        None,
    )
    if audio_stream is None:
        raise ValueError(f"No audio stream found in {path.name}")

    has_cover = any(
        s.get("codec_type") == "video" and s.get("disposition", {}).get("attached_pic", 0) == 1
        for s in data.get("streams", [])
    ) or any(s.get("codec_type") == "video" and s.get("codec_name") in ("mjpeg", "png") for s in data.get("streams", []))

    sample_rate = int(audio_stream.get("sample_rate", 48000))
    channels = int(audio_stream.get("channels", 2))
    raw_bits = audio_stream.get("bits_per_raw_sample") or audio_stream.get("bits_per_sample")
    bit_depth = int(raw_bits) if raw_bits and int(raw_bits) > 0 else 24
    duration = float(audio_stream.get("duration") or data.get("format", {}).get("duration") or 0.0)

    return {
        "sample_rate": sample_rate,
        "channels": channels,
        "bit_depth": bit_depth,
        "duration": duration,
        "has_cover_art": has_cover,
    }


def extract_cover_art(input_path: Path, cover_path: Path) -> bool:
    """Extract embedded cover art if present."""
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(input_path),
        "-an",
        "-vcodec",
        "copy",
        str(cover_path),
    ]
    res = subprocess.run(cmd, capture_output=True)
    return res.returncode == 0 and cover_path.exists() and cover_path.stat().st_size > 0


def decode_to_float32_wav(input_path: Path, wav_path: Path) -> None:
    """Decode any input audio file to 32-bit float WAV at native sample rate."""
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(input_path),
        "-vn",
        "-acodec",
        "pcm_f32le",
        str(wav_path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)


def encode_lossless_flac(
    audio: np.ndarray,
    sample_rate: int,
    output_flac_path: Path,
    bit_depth: int = 24,
    source_media_path: Optional[Path] = None,
    cover_path: Optional[Path] = None,
) -> None:
    """
    Write float32 numpy array (samples, channels) to 24-bit (or 16-bit) lossless FLAC,
    preserving tags and embedded cover art from the original file when available.
    """
    temp_wav = output_flac_path.with_suffix(".tmp.wav")
    subtype = "PCM_16" if bit_depth <= 16 else "PCM_24"

    # Ensure finite and within [-1.0, 1.0]
    clean = np.nan_to_num(audio, nan=0.0, posinf=0.999, neginf=-0.999)
    clean = np.clip(clean, -0.999999, 0.999999)
    sf.write(str(temp_wav), clean, sample_rate, subtype=subtype)

    try:
        cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(temp_wav)]
        meta_idx = None
        cover_idx = None
        next_idx = 1

        if source_media_path and source_media_path.exists():
            cmd.extend(["-i", str(source_media_path)])
            meta_idx = next_idx
            next_idx += 1

        if cover_path and cover_path.exists():
            cmd.extend(["-i", str(cover_path)])
            cover_idx = next_idx
            next_idx += 1

        cmd.extend(["-map", "0:a"])
        if cover_idx is not None:
            cmd.extend(["-map", f"{cover_idx}:v", "-c:v", "copy", "-disposition:v:0", "attached_pic"])
        if meta_idx is not None:
            cmd.extend(["-map_metadata", str(meta_idx)])

        cmd.extend(["-c:a", "flac", "-compression_level", "8", str(output_flac_path)])
        subprocess.run(cmd, check=True, capture_output=True)
    finally:
        if temp_wav.exists():
            temp_wav.unlink()
