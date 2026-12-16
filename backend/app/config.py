import os
import platform
import shutil
from pathlib import Path
from typing import Any, Dict

import torch

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent

ASSETS_DIR = BASE_DIR / "assets"
HRTF_DIR = ASSETS_DIR / "hrtf"
DEFAULT_SOFA_PATH = HRTF_DIR / "mit_kemar_normal_pinna.sofa"

# Hygienic separation of given/input music, working cache, and final 3D output music
INPUT_MUSIC_DIR = PROJECT_ROOT / "input_music"
OUTPUT_MUSIC_DIR = PROJECT_ROOT / "output_music"
WORKSPACE_DIR = BASE_DIR / "workspace"

for _d in (INPUT_MUSIC_DIR, OUTPUT_MUSIC_DIR, WORKSPACE_DIR, HRTF_DIR):
    _d.mkdir(parents=True, exist_ok=True)


def _get_ram_gb() -> float:
    try:
        if platform.system() == "Linux":
            with open("/proc/meminfo", "r", encoding="utf-8") as f:
                for line in f:
                    if line.startswith("MemTotal:"):
                        kb = int(line.split()[1])
                        return round(kb / (1024 * 1024), 1)
        elif platform.system() == "Windows":
            import ctypes

            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat))
            return round(stat.ullTotalPhys / (1024 ** 3), 1)
    except Exception:
        pass
    return 0.0


def detect_hardware_profile() -> Dict[str, Any]:
    """Detect OS, CPU, RAM, GPU/VRAM, and FFmpeg to tune DSP & AI separation."""
    cpu_cores = os.cpu_count() or 4
    ram_gb = _get_ram_gb()
    has_cuda = torch.cuda.is_available()
    has_mps = hasattr(torch.backends, "mps") and torch.backends.mps.is_available()

    device = "cpu"
    gpu_name = None
    vram_gb = 0.0
    demucs_segment = None

    if has_cuda:
        device = "cuda"
        props = torch.cuda.get_device_properties(0)
        gpu_name = props.name
        vram_gb = round(props.total_memory / (1024 ** 3), 2)
        # Prevent VRAM OOM on 4 GB GPUs like GTX 1650
        demucs_segment = 7 if vram_gb <= 4.5 else None
    elif has_mps:
        device = "mps"
        gpu_name = "Apple Silicon MPS"
    else:
        # Utilize physical/logical CPU cores efficiently when running on CPU
        torch.set_num_threads(max(1, min(cpu_cores, 8)))

    return {
        "os": f"{platform.system()} {platform.release()}",
        "arch": platform.machine(),
        "cpu_cores": cpu_cores,
        "ram_gb": ram_gb,
        "device": device,
        "gpu_name": gpu_name,
        "vram_gb": vram_gb,
        "demucs_segment": demucs_segment,
        "ffmpeg_ready": shutil.which("ffmpeg") is not None,
    }


HARDWARE = detect_hardware_profile()
DEVICE = HARDWARE["device"]

STEM_NAMES = ("vocals", "drums", "bass", "other")

DEFAULT_STEM_CONFIGS = {
    "vocals": {
        "azimuth": 0.0,
        "elevation": 6.0,
        "distance": 1.35,
        "gain_db": 0.5,
        "motion": "static",
        "speed": 0.05,
        "muted": False,
        "solo": False,
    },
    "drums": {
        "azimuth": 180.0,
        "elevation": 0.0,
        "distance": 1.75,
        "gain_db": 0.0,
        "motion": "static",
        "speed": 0.03,
        "muted": False,
        "solo": False,
    },
    "bass": {
        "azimuth": 0.0,
        "elevation": -10.0,
        "distance": 1.25,
        "gain_db": 0.0,
        "motion": "static",
        "speed": 0.02,
        "muted": False,
        "solo": False,
    },
    "other": {
        "azimuth": 40.0,
        "elevation": 10.0,
        "distance": 1.6,
        "gain_db": 0.0,
        "motion": "pendulum",
        "speed": 0.04,
        "muted": False,
        "solo": False,
    },
}

PRESETS = {
    "live_concert": {
        "label": "Live Concert Hall",
        "description": "Vocals front-center, drums wide behind, instruments gently sweeping the stage.",
        "room_type": "concert_hall",
        "reverb_wet": 0.22,
        "stems": DEFAULT_STEM_CONFIGS,
    },
    "orbit_3d": {
        "label": "3D Orbit (True 8D)",
        "description": "Vocals and instruments orbit smoothly around your head with grounded bass & drums.",
        "room_type": "studio",
        "reverb_wet": 0.16,
        "stems": {
            "vocals": {"azimuth": 0.0, "elevation": 8.0, "distance": 1.3, "gain_db": 0.5, "motion": "orbit_cw", "speed": 0.06, "muted": False, "solo": False},
            "drums": {"azimuth": 180.0, "elevation": -4.0, "distance": 1.7, "gain_db": 0.0, "motion": "static", "speed": 0.03, "muted": False, "solo": False},
            "bass": {"azimuth": 0.0, "elevation": -12.0, "distance": 1.2, "gain_db": 0.0, "motion": "static", "speed": 0.02, "muted": False, "solo": False},
            "other": {"azimuth": 180.0, "elevation": 14.0, "distance": 1.55, "gain_db": 0.0, "motion": "orbit_ccw", "speed": 0.045, "muted": False, "solo": False},
        },
    },
    "intimate_studio": {
        "label": "Intimate Studio",
        "description": "Close-up vocals, crisp dry room reflections, subtle figure-8 instrument movement.",
        "room_type": "studio",
        "reverb_wet": 0.12,
        "stems": {
            "vocals": {"azimuth": 0.0, "elevation": 2.0, "distance": 1.05, "gain_db": 0.5, "motion": "static", "speed": 0.04, "muted": False, "solo": False},
            "drums": {"azimuth": 180.0, "elevation": 0.0, "distance": 1.55, "gain_db": 0.0, "motion": "static", "speed": 0.03, "muted": False, "solo": False},
            "bass": {"azimuth": 0.0, "elevation": -6.0, "distance": 1.2, "gain_db": 0.0, "motion": "static", "speed": 0.02, "muted": False, "solo": False},
            "other": {"azimuth": -35.0, "elevation": 6.0, "distance": 1.4, "gain_db": 0.0, "motion": "figure8", "speed": 0.035, "muted": False, "solo": False},
        },
    },
    "immersion_dome": {
        "label": "Immersion Dome",
        "description": "Elevated 3D soundfield with lush cathedral acoustics.",
        "room_type": "cathedral",
        "reverb_wet": 0.28,
        "stems": {
            "vocals": {"azimuth": 0.0, "elevation": 20.0, "distance": 1.25, "gain_db": 0.5, "motion": "pendulum", "speed": 0.035, "muted": False, "solo": False},
            "drums": {"azimuth": 180.0, "elevation": -6.0, "distance": 1.65, "gain_db": 0.0, "motion": "static", "speed": 0.02, "muted": False, "solo": False},
            "bass": {"azimuth": 0.0, "elevation": -15.0, "distance": 1.2, "gain_db": 0.0, "motion": "static", "speed": 0.02, "muted": False, "solo": False},
            "other": {"azimuth": 90.0, "elevation": 28.0, "distance": 1.5, "gain_db": 0.0, "motion": "orbit_cw", "speed": 0.05, "muted": False, "solo": False},
        },
    },
}
