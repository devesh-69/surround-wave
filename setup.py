#!/usr/bin/env python3
"""
Surround Wave — Cross-Platform Preflight Check & Installer (Fedora Linux & Windows)
Author: Devesh Tatkare (https://deveshtatkare.com/)
License: MIT
"""
import argparse
import os
import platform
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
VENV_DIR = BACKEND_DIR / ".venv"
REQ_FILE = BACKEND_DIR / "requirements.txt"
SOFA_PATH = BACKEND_DIR / "assets" / "hrtf" / "mit_kemar_normal_pinna.sofa"
SOFA_URL = "https://sofacoustics.org/data/database/mit/mit_kemar_normal_pinna.sofa"

HYGIENIC_DIRS = [
    ROOT / "input_music",
    ROOT / "output_music",
    ROOT / "Sample Music",
    BACKEND_DIR / "workspace",
    BACKEND_DIR / "assets" / "hrtf",
]

IS_WINDOWS = platform.system() == "Windows"


def venv_python() -> Path:
    return VENV_DIR / ("Scripts/python.exe" if IS_WINDOWS else "bin/python")


def venv_pip() -> Path:
    return VENV_DIR / ("Scripts/pip.exe" if IS_WINDOWS else "bin/pip")


def ask_permission(prompt: str, auto_yes: bool) -> bool:
    if auto_yes:
        print(f"  [auto-yes] {prompt}")
        return True
    ans = input(f"  -> {prompt} [y/N]: ").strip().lower()
    return ans in ("y", "yes")


def detect_system_resources():
    print("\n=== 1. System & Hardware Detection ===")
    print(f"  OS       : {platform.system()} {platform.release()} ({platform.machine()})")
    print(f"  CPU Cores: {os.cpu_count() or 'unknown'}")

    nvidia_smi = shutil.which("nvidia-smi")
    if nvidia_smi:
        res = subprocess.run(
            [nvidia_smi, "--query-gpu=name,memory.total", "--format=csv,noheader"],
            capture_output=True,
            text=True,
        )
        if res.returncode == 0 and res.stdout.strip():
            print(f"  GPU      : {res.stdout.strip()} (CUDA acceleration available)")
        else:
            print("  GPU      : NVIDIA driver detected (check nvidia-smi)")
    else:
        print("  GPU      : No NVIDIA GPU detected (will use optimized multi-core CPU)")

    for tool in ("ffmpeg", "ffprobe", "node", "npm"):
        path = shutil.which(tool)
        status = f"OK ({path})" if path else "MISSING"
        print(f"  {tool:<9}: {status}")


def check_hygienic_folders():
    print("\n=== 2. Hygienic Folder Structure ===")
    for d in HYGIENIC_DIRS:
        existed = d.exists()
        d.mkdir(parents=True, exist_ok=True)
        print(f"  {d.relative_to(ROOT)}/ : {'OK' if existed else 'Created'}")


def find_compatible_python() -> str:
    # On Fedora 45+, system python3 may be 3.15 while PyTorch wheels target 3.11-3.13
    for candidate in ("python3.13", "python3.12", "python3.11", sys.executable):
        found = shutil.which(candidate) if not Path(candidate).is_absolute() else candidate
        if found:
            return found
    return sys.executable


def check_and_install_backend(auto_yes: bool):
    print("\n=== 3. Python Backend & Requirements Check ===")
    if not VENV_DIR.exists() or not venv_python().exists():
        py_bin = find_compatible_python()
        print(f"  Virtualenv missing at {VENV_DIR} (will use {py_bin})")
        if ask_permission("Create Python virtual environment?", auto_yes):
            subprocess.run([py_bin, "-m", "venv", str(VENV_DIR)], check=True)
        else:
            print("  Skipped venv creation.")
            return

    # Check which packages from requirements.txt are already installed
    installed_raw = subprocess.run(
        [str(venv_pip()), "list", "--format=freeze"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    installed = {
        line.split("==")[0].strip().lower().replace("_", "-")
        for line in installed_raw.splitlines()
        if "==" in line
    }

    required = []
    for line in REQ_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        pkg = line.split(">=")[0].split("==")[0].split("[")[0].strip().lower().replace("_", "-")
        required.append((pkg, line))

    missing = [raw for pkg, raw in required if pkg not in installed]
    if not missing:
        print("  All requirements.txt packages are already installed!")
    else:
        print(f"  Missing Python packages ({len(missing)}): {', '.join(missing)}")
        if ask_permission("Install missing Python packages into backend/.venv?", auto_yes):
            subprocess.run([str(venv_pip()), "install", "--upgrade", "pip"], check=True)
            subprocess.run([str(venv_pip()), "install", "-r", str(REQ_FILE)], check=True)
        else:
            print("  Skipped Python package installation.")


def check_and_install_frontend(auto_yes: bool):
    print("\n=== 4. Frontend Dependencies Check ===")
    node_mods = FRONTEND_DIR / "node_modules"
    if node_mods.exists():
        print("  frontend/node_modules : OK")
        return
    if not shutil.which("npm"):
        print("  npm not found! Install Node.js first:")
        print("    Fedora 45: sudo dnf install nodejs npm")
        print("    Windows  : winget install OpenJS.NodeJS.LTS")
        return
    print("  frontend/node_modules : MISSING")
    if ask_permission("Run 'npm install' in frontend/?", auto_yes):
        subprocess.run(["npm", "install"], cwd=str(FRONTEND_DIR), shell=IS_WINDOWS, check=True)


def check_and_download_hrtf(auto_yes: bool):
    print("\n=== 5. SOFA HRTF Dataset Check ===")
    if SOFA_PATH.exists() and SOFA_PATH.stat().st_size > 100_000:
        print(f"  MIT KEMAR SOFA : OK ({SOFA_PATH.stat().st_size // 1024} KB)")
        return
    print("  MIT KEMAR SOFA : MISSING")
    if ask_permission("Download free MIT KEMAR .sofa HRTF dataset (1.1 MB)?", auto_yes):
        SOFA_PATH.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(SOFA_URL, SOFA_PATH)
        print(f"  Downloaded to {SOFA_PATH}")


def main():
    parser = argparse.ArgumentParser(description="Surround Wave Setup & Resource Check")
    parser.add_argument("-y", "--yes", action="store_true", help="Auto-approve installations")
    args = parser.parse_args()

    detect_system_resources()
    check_hygienic_folders()
    check_and_install_backend(args.yes)
    check_and_install_frontend(args.yes)
    check_and_download_hrtf(args.yes)

    print("\n=== Setup Check Complete ===")
    if not shutil.which("ffmpeg"):
        print("NOTE: FFmpeg is required. Install it via:")
        print("  Fedora 45: sudo dnf install ffmpeg")
        print("  Windows  : winget install Gyan.FFmpeg")
    print("Run './start.sh' (Fedora/Linux) or 'start.bat' (Windows) to launch Surround Wave.")


if __name__ == "__main__":
    main()
