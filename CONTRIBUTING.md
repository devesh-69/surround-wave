# Contributing to Surround Wave

Thank you for helping improve **Surround Wave**!

## Development Setup

1. Fork this repository and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/surround-wave.git
   cd surround-wave
   ```
2. Run the preflight installer:
   ```bash
   python3 setup.py
   ```
3. Start the backend and frontend:
   - Linux/macOS: `./start.sh`
   - Windows: `start.bat`

## Guidelines

- **Audio Quality First:** Any DSP changes in `backend/app/services/` must preserve lossless 24-bit FLAC integrity, avoid clipping (`peak <= 0.96`), and avoid DC offset or phase-cancellation muddiness.
- **No Copyrighted Audio:** Never commit `.flac`, `.mp3`, or `.wav` music files to the repository.
- **Frontend Checks:** Run `npm run build` inside `frontend/` before opening a pull request to verify TypeScript types and Vite bundling pass cleanly.
- **Clean Commits:** Keep PRs focused on a single feature or bug fix with a clear description.
