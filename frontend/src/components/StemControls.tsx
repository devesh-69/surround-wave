import React from "react";
import { Volume2, VolumeX } from "lucide-react";
import { STEM_META, type MotionType, type StemConfig, type StemName, type StemsMap } from "../types";

interface StemControlsProps {
  stems: StemsMap;
  selectedStem: StemName;
  onSelectStem: (s: StemName) => void;
  onChangeStem: (s: StemName, patch: Partial<StemConfig>) => void;
}

const STEM_ORDER: StemName[] = ["vocals", "drums", "bass", "other"];
const MOTIONS: { value: MotionType; label: string }[] = [
  { value: "static", label: "Static" },
  { value: "orbit_cw", label: "Orbit CW" },
  { value: "orbit_ccw", label: "Orbit CCW" },
  { value: "pendulum", label: "Pendulum" },
  { value: "figure8", label: "Figure-8" },
];

export const StemControls: React.FC<StemControlsProps> = ({
  stems,
  selectedStem,
  onSelectStem,
  onChangeStem,
}) => {
  const cfg = stems[selectedStem];
  const meta = STEM_META[selectedStem];

  return (
    <div
      className="flex flex-col gap-4 rounded-2xl border p-4 shadow-sm"
      style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)" }}
    >
      {/* Stem Tabs */}
      <div className="grid grid-cols-4 gap-2">
        {STEM_ORDER.map((s) => {
          const m = STEM_META[s];
          const sc = stems[s];
          const active = s === selectedStem;
          return (
            <button
              key={s}
              onClick={() => onSelectStem(s)}
              className="flex flex-col items-start rounded-xl border px-3 py-2 text-left transition"
              style={
                active
                  ? {
                      borderColor: "var(--sw-accent)",
                      backgroundColor: "rgba(217, 119, 6, 0.08)",
                    }
                  : {
                      borderColor: "var(--sw-border)",
                      backgroundColor: "rgba(0, 0, 0, 0.02)",
                    }
              }
            >
              <div className="flex w-full items-center justify-between">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  {sc.motion === "static" ? "Fixed" : sc.motion.replace("_", " ")}
                </span>
              </div>
              <span className="mt-1.5 text-xs font-semibold text-zinc-900">{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Selected Stem Header + Mute / Solo */}
      <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--sw-border)" }}>
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">{meta.label}</h3>
          <p className="text-xs text-zinc-500">{meta.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onChangeStem(selectedStem, { muted: !cfg.muted })}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              cfg.muted
                ? "bg-rose-50 text-rose-700 border-rose-300"
                : "bg-zinc-100 text-zinc-700 border-zinc-200 hover:bg-zinc-200"
            }`}
          >
            {cfg.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            Mute
          </button>
          <button
            onClick={() => onChangeStem(selectedStem, { solo: !cfg.solo })}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              cfg.solo
                ? "bg-amber-100 text-amber-800 border-amber-300"
                : "bg-zinc-100 text-zinc-700 border-zinc-200 hover:bg-zinc-200"
            }`}
          >
            Solo
          </button>
        </div>
      </div>

      {/* Sliders */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-zinc-700">
            <span>Azimuth</span>
            <span className="font-mono font-semibold" style={{ color: "var(--sw-accent)" }}>
              {cfg.azimuth}°
            </span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={cfg.azimuth}
            onChange={(e) => onChangeStem(selectedStem, { azimuth: Number(e.target.value) })}
            style={{ accentColor: "var(--sw-accent)" }}
          />
        </label>

        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-zinc-700">
            <span>Elevation</span>
            <span className="font-mono font-semibold" style={{ color: "var(--sw-accent)" }}>
              {cfg.elevation}°
            </span>
          </div>
          <input
            type="range"
            min={-45}
            max={60}
            step={1}
            value={cfg.elevation}
            onChange={(e) => onChangeStem(selectedStem, { elevation: Number(e.target.value) })}
            style={{ accentColor: "var(--sw-accent)" }}
          />
        </label>

        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-zinc-700">
            <span>Distance</span>
            <span className="font-mono font-semibold" style={{ color: "var(--sw-accent)" }}>
              {cfg.distance.toFixed(2)} m
            </span>
          </div>
          <input
            type="range"
            min={0.6}
            max={3.5}
            step={0.05}
            value={cfg.distance}
            onChange={(e) => onChangeStem(selectedStem, { distance: Number(e.target.value) })}
            style={{ accentColor: "var(--sw-accent)" }}
          />
        </label>

        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-zinc-700">
            <span>Gain</span>
            <span className="font-mono font-semibold" style={{ color: "var(--sw-accent)" }}>
              {cfg.gain_db > 0 ? `+${cfg.gain_db}` : cfg.gain_db} dB
            </span>
          </div>
          <input
            type="range"
            min={-24}
            max={12}
            step={0.5}
            value={cfg.gain_db}
            onChange={(e) => onChangeStem(selectedStem, { gain_db: Number(e.target.value) })}
            style={{ accentColor: "var(--sw-accent)" }}
          />
        </label>
      </div>

      {/* Motion Pattern */}
      <div className="flex flex-col gap-2 pt-1">
        <div className="flex items-center justify-between text-xs text-zinc-700">
          <span className="font-medium">3D Motion Path</span>
          {cfg.motion !== "static" && (
            <span className="font-mono font-semibold" style={{ color: "var(--sw-accent)" }}>
              {cfg.speed.toFixed(3)} Hz
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MOTIONS.map((m) => (
            <button
              key={m.value}
              onClick={() => onChangeStem(selectedStem, { motion: m.value })}
              className="rounded-lg px-2.5 py-1 text-xs font-medium transition"
              style={
                cfg.motion === m.value
                  ? { backgroundColor: "var(--sw-accent)", color: "var(--sw-accent-text)" }
                  : { backgroundColor: "rgba(0,0,0,0.05)", color: "#3f3f46" }
              }
            >
              {m.label}
            </button>
          ))}
        </div>
        {cfg.motion !== "static" && (
          <input
            type="range"
            min={0.01}
            max={0.2}
            step={0.005}
            value={cfg.speed}
            onChange={(e) => onChangeStem(selectedStem, { speed: Number(e.target.value) })}
            className="mt-1"
            style={{ accentColor: "var(--sw-accent)" }}
          />
        )}
      </div>
    </div>
  );
};
