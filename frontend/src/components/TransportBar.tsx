import React from "react";
import { Pause, Play, Volume2 } from "lucide-react";

interface TransportBarProps {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  bypass: boolean;
  masterVolume: number;
  disabled: boolean;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onToggleBypass: () => void;
  onVolumeChange: (v: number) => void;
}

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  isPlaying,
  currentTime,
  duration,
  bypass,
  masterVolume,
  disabled,
  onTogglePlay,
  onSeek,
  onToggleBypass,
  onVolumeChange,
}) => {
  return (
    <div
      className="flex flex-wrap items-center gap-4 rounded-2xl border px-4 py-3 shadow-sm backdrop-blur"
      style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)" }}
    >
      <button
        disabled={disabled}
        onClick={onTogglePlay}
        className="flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition hover:brightness-110 disabled:opacity-40"
        style={{ backgroundColor: "var(--sw-accent)", color: "var(--sw-accent-text)" }}
      >
        {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
      </button>

      <div className="flex min-w-[200px] flex-1 items-center gap-3">
        <span className="w-10 text-right font-mono text-xs text-zinc-500">
          {fmtTime(currentTime)}
        </span>
        <input
          type="range"
          disabled={disabled || duration <= 0}
          min={0}
          max={duration || 100}
          step={0.1}
          value={currentTime}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="flex-1"
          style={{ accentColor: "var(--sw-accent)" }}
        />
        <span className="w-10 font-mono text-xs text-zinc-500">{fmtTime(duration)}</span>
      </div>

      <button
        disabled={disabled}
        onClick={onToggleBypass}
        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
          bypass
            ? "border-amber-400 bg-amber-50 text-amber-800"
            : "border-zinc-300 bg-zinc-100 text-zinc-800 hover:bg-zinc-200"
        }`}
      >
        {bypass ? "Original Stereo (A)" : "3D Spatial Active (B)"}
      </button>

      <div className="flex items-center gap-2">
        <Volume2 className="h-4 w-4 text-zinc-500" />
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={masterVolume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          className="w-20"
          style={{ accentColor: "var(--sw-accent)" }}
        />
      </div>
    </div>
  );
};
