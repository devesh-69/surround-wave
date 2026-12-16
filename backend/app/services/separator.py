import subprocess
import sys
from pathlib import Path
from typing import Callable, Dict, Optional

from app.config import DEVICE, HARDWARE, STEM_NAMES


def separate_stems(
    input_wav_path: Path,
    stems_out_dir: Path,
    model_name: str = "htdemucs",
    progress_cb: Optional[Callable[[float, str], None]] = None,
) -> Dict[str, Path]:
    """
    Run Demucs stem separation into 4 float32 WAV stems (vocals, drums, bass, other).
    Uses CUDA GPU when available.
    """
    stems_out_dir.mkdir(parents=True, exist_ok=True)
    expected = {name: stems_out_dir / f"{name}.wav" for name in STEM_NAMES}
    if all(p.exists() and p.stat().st_size > 0 for p in expected.values()):
        if progress_cb:
            progress_cb(1.0, "Using cached separated stems")
        return expected

    if progress_cb:
        progress_cb(0.15, f"Separating stems with {model_name} on {DEVICE.upper()}...")

    tmp_demucs_dir = stems_out_dir / "_demucs_tmp"
    cmd = [
        sys.executable,
        "-m",
        "demucs.separate",
        "-n",
        model_name,
        "--float32",
        "-d",
        DEVICE,
        "-o",
        str(tmp_demucs_dir),
    ]
    if HARDWARE.get("demucs_segment") is not None:
        cmd.extend(["--segment", str(HARDWARE["demucs_segment"])])
    cmd.append(str(input_wav_path))
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"Demucs failed:\n{proc.stderr[-1000:]}")

    stem_subdir = tmp_demucs_dir / model_name / input_wav_path.stem
    if not stem_subdir.exists():
        raise FileNotFoundError(f"Expected Demucs output directory not found: {stem_subdir}")

    for name in STEM_NAMES:
        src = stem_subdir / f"{name}.wav"
        if not src.exists():
            raise FileNotFoundError(f"Missing stem {name}.wav from Demucs")
        src.replace(expected[name])

    # Clean up temporary demucs directory
    for p in sorted(tmp_demucs_dir.rglob("*"), reverse=True):
        if p.is_file():
            p.unlink()
        elif p.is_dir():
            p.rmdir()
    if tmp_demucs_dir.exists():
        tmp_demucs_dir.rmdir()

    if progress_cb:
        progress_cb(1.0, "Stem separation complete")
    return expected
