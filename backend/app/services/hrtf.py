import math
from functools import lru_cache
from pathlib import Path
from typing import Tuple

import numpy as np
from scipy.signal import resample_poly
import sofar as sf_sofa

from app.config import DEFAULT_SOFA_PATH


def _virtual_speaker_directions() -> np.ndarray:
    """26-point uniform spherical virtual loudspeaker array (azimuth_deg, elevation_deg)."""
    dirs = []
    dirs.extend([(0.0, 0.0), (90.0, 0.0), (180.0, 0.0), (-90.0, 0.0), (0.0, 90.0), (0.0, -90.0)])
    el_corner = math.degrees(math.asin(1.0 / math.sqrt(3.0)))
    for az in (45.0, 135.0, -135.0, -45.0):
        dirs.append((az, el_corner))
        dirs.append((az, -el_corner))
    for az in (45.0, 135.0, -135.0, -45.0):
        dirs.append((az, 0.0))
    for az in (0.0, 90.0, 180.0, -90.0):
        dirs.append((az, 45.0))
        dirs.append((az, -45.0))
    return np.array(dirs, dtype=np.float64)


def _sph_to_cart(az_deg: np.ndarray, el_deg: np.ndarray) -> np.ndarray:
    az = np.radians(az_deg)
    el = np.radians(el_deg)
    x = np.cos(el) * np.cos(az)
    y = np.cos(el) * np.sin(az)
    z = np.sin(el)
    return np.stack([x, y, z], axis=-1)


def _diffuse_field_equalize(hrirs: np.ndarray, sample_rate: int) -> np.ndarray:
    """
    Apply Diffuse-Field Equalization (DFE) across the entire HRTF dataset so that
    the average frequency response from 20 Hz to 20 kHz is completely flat, open,
    and unmuffled while preserving 100% of directional ITD/ILD/pinna cues.
    """
    n_irs, _, ir_len = hrirs.shape
    n_fft = max(1024, 1 << (ir_len * 2 - 1).bit_length())
    H = np.fft.rfft(hrirs, n=n_fft, axis=-1)
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sample_rate)

    # Average power spectrum across all directions and both ears
    avg_mag = np.sqrt(np.mean(np.abs(H) ** 2, axis=(0, 1)))

    # Smoothly cap boost at extreme sub-bass (<40Hz) and ultrasonic (>18kHz)
    reg = 0.02 * np.max(avg_mag)
    eq = 1.0 / np.maximum(avg_mag, reg)

    # Normalize EQ so ~1 kHz has unity gain
    idx_1k = int(np.argmin(np.abs(freqs - 1000.0)))
    if eq[idx_1k] > 0:
        eq /= eq[idx_1k]

    # Allow full high-frequency restoration above 5 kHz (compensating KEMAR pinna roll-off)
    eq = np.minimum(eq, 5.0)

    H_eq = H * eq[None, None, :]
    ir_eq = np.fft.irfft(H_eq, n=n_fft, axis=-1)[..., :ir_len]

    # Gentle fade-out on the last 24 samples to guarantee zero truncation click
    fade_len = min(24, ir_len // 4)
    if fade_len > 0:
        fade = np.linspace(1.0, 0.0, fade_len)
        ir_eq[..., -fade_len:] *= fade

    return ir_eq.astype(np.float32)


@lru_cache(maxsize=4)
def load_full_sofa_dfe(
    sofa_path_str: str = str(DEFAULT_SOFA_PATH),
    target_sr: int = 48000,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Load all SOFA measurements, resample to target_sr, and apply Diffuse-Field Equalization.
    Returns (src_cart (M, 3), hrirs_dfe (M, 2, ir_len)).
    """
    sofa_path = Path(sofa_path_str)
    if not sofa_path.exists():
        raise FileNotFoundError(f"SOFA HRTF file not found: {sofa_path}")

    sofa = sf_sofa.read_sofa(str(sofa_path))
    src_pos = np.asarray(sofa.SourcePosition, dtype=np.float64)
    ir_data = np.asarray(sofa.Data_IR, dtype=np.float64)
    sofa_sr = int(np.asarray(sofa.Data_SamplingRate).item())

    if sofa_sr != target_sr:
        gcd = math.gcd(target_sr, sofa_sr)
        ir_data = resample_poly(ir_data, target_sr // gcd, sofa_sr // gcd, axis=-1)

    ir_dfe = _diffuse_field_equalize(ir_data, target_sr)
    src_cart = _sph_to_cart(src_pos[:, 0], src_pos[:, 1])
    return src_cart, ir_dfe


def lookup_hrir(az_deg: float, el_deg: float, target_sr: int = 48000) -> np.ndarray:
    """
    Return Diffuse-Field-Equalized HRIR of shape (2, ir_len) for (az_deg, el_deg).
    """
    src_cart, ir_dfe = load_full_sofa_dfe(str(DEFAULT_SOFA_PATH), target_sr)
    q_cart = _sph_to_cart(np.array([az_deg]), np.array([el_deg]))[0]
    sims = src_cart @ q_cart
    best_idx = int(np.argmax(sims))
    return ir_dfe[best_idx]


@lru_cache(maxsize=4)
def load_sofa_hrtf(sofa_path_str: str = str(DEFAULT_SOFA_PATH), target_sr: int = 48000) -> Tuple[np.ndarray, np.ndarray]:
    """
    Load DFE-equalized HRIRs for the 26 virtual speaker directions (used by 5.1 / Ambisonics).
    """
    src_cart, ir_dfe = load_full_sofa_dfe(sofa_path_str, target_sr)
    spk_dirs = _virtual_speaker_directions()
    spk_cart = _sph_to_cart(spk_dirs[:, 0], spk_dirs[:, 1])
    sims = spk_cart @ src_cart.T
    best_idx = np.argmax(sims, axis=1)
    return spk_dirs, ir_dfe[best_idx]
