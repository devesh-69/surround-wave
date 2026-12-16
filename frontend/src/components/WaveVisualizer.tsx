import React, { useEffect, useRef } from "react";

interface WaveVisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  accentColor: string;
  secondaryColor: string;
}

/**
 * Fluid harmonic wave visualizer driven by Web Audio AnalyserNode.
 * Uses smooth phase-shifted sine harmonics when idle and real-time FFT/time-domain
 * energy modulation when playing — avoiding jerky or childish bounce animations.
 */
export const WaveVisualizer: React.FC<WaveVisualizerProps> = ({
  analyser,
  isPlaying,
  accentColor,
  secondaryColor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const timeData = analyser ? new Uint8Array(analyser.fftSize) : null;
    let phase = 0;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      let bassEnergy = 0.08;
      let midEnergy = 0.05;
      if (analyser && isPlaying && freqData && timeData) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
        let bSum = 0;
        for (let i = 0; i < 12; i++) bSum += freqData[i];
        bassEnergy = Math.max(0.08, bSum / (12 * 255));

        let mSum = 0;
        for (let i = 12; i < 64; i++) mSum += freqData[i];
        midEnergy = Math.max(0.05, mSum / (52 * 255));
      }

      phase += isPlaying ? 0.035 + bassEnergy * 0.04 : 0.014;

      const waves = [
        { amp: h * (0.14 + bassEnergy * 0.28), freq: 1.6, speed: 1.0, color: accentColor, alpha: 0.75, width: 2.0 },
        { amp: h * (0.10 + midEnergy * 0.24), freq: 2.4, speed: -1.3, color: secondaryColor, alpha: 0.55, width: 1.5 },
        { amp: h * (0.07 + bassEnergy * 0.16), freq: 3.3, speed: 0.7, color: accentColor, alpha: 0.30, width: 1.2 },
      ];

      waves.forEach((wave) => {
        ctx.beginPath();
        ctx.strokeStyle = wave.color;
        ctx.globalAlpha = wave.alpha;
        ctx.lineWidth = wave.width;

        for (let x = 0; x <= w; x += 4) {
          const normX = x / w;
          // Smooth Hanning window at edges so wave tapers cleanly
          const edgeWindow = Math.sin(normX * Math.PI);
          let sampleOffset = 0;
          if (timeData && isPlaying) {
            const idx = Math.floor(normX * (timeData.length - 1));
            sampleOffset = ((timeData[idx] - 128) / 128) * (h * 0.18);
          }
          const y =
            h / 2 +
            (Math.sin(normX * Math.PI * 2 * wave.freq + phase * wave.speed) * wave.amp +
              sampleOffset) *
              edgeWindow;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [analyser, isPlaying, accentColor, secondaryColor]);

  return (
    <canvas
      ref={canvasRef}
      className="h-12 w-full rounded-xl border shadow-sm"
      style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)" }}
    />
  );
};
