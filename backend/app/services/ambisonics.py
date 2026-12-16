import math
from functools import lru_cache
import numpy as np
from scipy.signal import butter, sosfiltfilt, fftconvolve

from app.config import DEFAULT_SOFA_PATH
from app.services.hrtf import load_sofa_hrtf

NUM_AMBISONIC_CHANNELS = 16  # 3rd-order (3 + 1)^2 = 16 (ACN / SN3D)


def encode_sh_sn3d(az_rad: np.ndarray, el_rad: np.ndarray) -> np.ndarray:
    """
    Compute 3rd-order Ambisonic ACN/SN3D spherical harmonic weights.
    Inputs can be scalars or 1D arrays of length N.
    Returns shape (..., 16).
    """
    cos_el = np.cos(el_rad)
    x = cos_el * np.cos(az_rad)
    y = cos_el * np.sin(az_rad)
    z = np.sin(el_rad)

    x2 = x * x
    y2 = y * y
    z2 = z * z

    s3 = math.sqrt(3.0)
    s15 = math.sqrt(15.0)
    s5_8 = math.sqrt(5.0 / 8.0)
    s3_8 = math.sqrt(3.0 / 8.0)
    s15_4 = math.sqrt(15.0 / 4.0)

    w0 = np.ones_like(x)
    # Order 1
    w1 = y
    w2 = z
    w3 = x
    # Order 2
    w4 = s3 * x * y
    w5 = s3 * y * z
    w6 = 0.5 * (3.0 * z2 - 1.0)
    w7 = s3 * x * z
    w8 = 0.5 * s3 * (x2 - y2)
    # Order 3
    w9 = s5_8 * y * (3.0 * x2 - y2)
    w10 = s15 * x * y * z
    w11 = s3_8 * y * (5.0 * z2 - 1.0)
    w12 = 0.5 * z * (5.0 * z2 - 3.0)
    w13 = s3_8 * x * (5.0 * z2 - 1.0)
    w14 = s15_4 * z * (x2 - y2)
    w15 = s5_8 * x * (x2 - 3.0 * y2)

    return np.stack([w0, w1, w2, w3, w4, w5, w6, w7, w8, w9, w10, w11, w12, w13, w14, w15], axis=-1)


def encode_stereo_to_ambisonics(
    stem_audio: np.ndarray,
    az_deg: np.ndarray,
    el_deg: np.ndarray,
    gain: np.ndarray,
    stereo_spread_deg: float = 40.0,
) -> np.ndarray:
    """
    Encode a stereo stem (N, 2) into 3rd-order Ambisonics (N, 16) using continuous
    sample-accurate spherical harmonics with left/right stereo spread.
    """
    n_samples = stem_audio.shape[0]
    if stem_audio.ndim == 1 or stem_audio.shape[1] == 1:
        mono = stem_audio.reshape(-1) * gain
        sh = encode_sh_sn3d(np.radians(az_deg), np.radians(el_deg))
        return (mono[:, None] * sh).astype(np.float32)

    half_spread = stereo_spread_deg * 0.5
    az_l = np.radians(az_deg + half_spread)
    az_r = np.radians(az_deg - half_spread)
    el_r = np.radians(el_deg)

    sh_l = encode_sh_sn3d(az_l, el_r)  # (N, 16)
    sh_r = encode_sh_sn3d(az_r, el_r)  # (N, 16)

    sig_l = (stem_audio[:, 0] * gain * 0.70710678)[:, None]
    sig_r = (stem_audio[:, 1] * gain * 0.70710678)[:, None]

    ambi = sig_l * sh_l + sig_r * sh_r
    return ambi.astype(np.float32)


@lru_cache(maxsize=4)
def build_binaural_decoder_filters(target_sr: int = 48000, sofa_path_str: str = str(DEFAULT_SOFA_PATH)) -> np.ndarray:
    """
    Precompute 16-channel Ambisonic-to-Binaural FIR filters of shape (16, 2, ir_len).
    Combines pseudo-inverse virtual speaker decoding with max-rE weighting for
    smooth, phase-coherent, coloration-free binaural rendering.
    """
    spk_dirs, hrirs = load_sofa_hrtf(sofa_path_str, target_sr)  # (26, 2), (26, 2, ir_len)
    sh_spk = encode_sh_sn3d(np.radians(spk_dirs[:, 0]), np.radians(spk_dirs[:, 1]))  # (26, 16)

    # Pseudo-inverse decoder matrix D: (26, 16)
    # Apply max-rE weights per order l=0..3 to suppress spatial sidelobes
    max_re_3rd = np.array([
        1.0,
        0.7746, 0.7746, 0.7746,
        0.4619, 0.4619, 0.4619, 0.4619, 0.4619,
        0.1895, 0.1895, 0.1895, 0.1895, 0.1895, 0.1895, 0.1895,
    ], dtype=np.float64)

    pinv = np.linalg.pinv(sh_spk)  # (16, 26)
    decoder = pinv.T * max_re_3rd[None, :]  # (26, 16)

    # Combine with HRIRs: filters[ch, ear, t] = sum_spk decoder[spk, ch] * hrirs[spk, ear, t]
    filters = np.einsum("sc,set->cet", decoder, hrirs).astype(np.float32)

    # Calibrate energy so a front-facing unit source (az=0, el=0) yields ~0 dB RMS
    front_sh = encode_sh_sn3d(np.array([0.0]), np.array([0.0]))[0]  # (16,)
    front_ir_l = np.sum(filters[:, 0, :] * front_sh[:, None], axis=0)
    energy = float(np.sqrt(np.sum(front_ir_l ** 2)))
    if energy > 1e-6:
        filters /= energy

    return filters


def decode_ambisonics_to_binaural(ambi: np.ndarray, sample_rate: int) -> np.ndarray:
    """
    Decode 16-channel Ambisonics (N, 16) to Binaural Stereo (N, 2) via SOFA HRTF filters.
    """
    filters = build_binaural_decoder_filters(sample_rate)  # (16, 2, ir_len)
    n_samples = ambi.shape[0]
    out = np.zeros((n_samples, 2), dtype=np.float64)

    for ch in range(NUM_AMBISONIC_CHANNELS):
        sig = ambi[:, ch]
        if np.max(np.abs(sig)) < 1e-8:
            continue
        conv_l = fftconvolve(sig, filters[ch, 0], mode="full")[:n_samples]
        conv_r = fftconvolve(sig, filters[ch, 1], mode="full")[:n_samples]
        out[:, 0] += conv_l
        out[:, 1] += conv_r

    return out.astype(np.float32)


def decode_ambisonics_to_5_1(ambi: np.ndarray, bass_stem: np.ndarray, sample_rate: int) -> np.ndarray:
    """
    Decode 16-channel Ambisonics (N, 16) to ITU 5.1 Surround (FL, FR, C, LFE, SL, SR).
    """
    # ITU-R BS.775 speaker angles in degrees: FL(+30), FR(-30), C(0), SL(+110), SR(-110)
    spk_az = np.radians(np.array([30.0, -30.0, 0.0, 110.0, -110.0]))
    spk_el = np.zeros_like(spk_az)
    sh_5 = encode_sh_sn3d(spk_az, spk_el)  # (5, 16)
    dec_5 = np.linalg.pinv(sh_5).T  # (5, 16)

    five_ch = ambi @ dec_5.T  # (N, 5)

    # LFE channel: 4th-order Butterworth low-pass at 120 Hz on mono bass stem
    n_samples = ambi.shape[0]
    if bass_stem is not None and bass_stem.shape[0] == n_samples:
        bass_mono = np.mean(bass_stem, axis=1) if bass_stem.ndim > 1 else bass_stem
        sos = butter(4, 120.0, btype="low", fs=sample_rate, output="sos")
        lfe = sosfiltfilt(sos, bass_mono) * 0.7
    else:
        lfe = np.zeros(n_samples, dtype=np.float32)

    # Standard FLAC/WAV 5.1 channel order: FL, FR, FC, LFE, BL(SL), BR(SR)
    out = np.column_stack([
        five_ch[:, 0],  # FL
        five_ch[:, 1],  # FR
        five_ch[:, 2],  # C
        lfe,            # LFE
        five_ch[:, 3],  # SL
        five_ch[:, 4],  # SR
    ])
    return out.astype(np.float32)
