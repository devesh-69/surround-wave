/**
 * Surround Wave — Interactive 3D Spatial Audio Studio UI
 * Author: Devesh Tatkare (https://deveshtatkare.com/)
 * License: MIT
 */
import React, { useEffect, useRef, useState } from "react";
import {
  Cpu,
  Disc3,
  Download,
  FolderOutput,
  Headphones,
  Loader2,
  Palette,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  coverUrl,
  downloadUrl,
  getHealth,
  getPresets,
  pollJob,
  startRender,
  startSeparation,
  uploadAudio,
  type HealthInfo,
} from "./api/client";
import { SpatialEngine } from "./audio/SpatialEngine";
import { SurroundWaveLogo } from "./components/Logo";
import { Stage3D } from "./components/Stage3D";
import { StemControls } from "./components/StemControls";
import { TransportBar } from "./components/TransportBar";
import { WaveVisualizer } from "./components/WaveVisualizer";
import { applyBrandKit, BRAND_KITS, type BrandKitId } from "./themes/brandKits";
import type {
  AudioInfo,
  JobStatus,
  OutputFormat,
  Preset,
  RoomType,
  StemConfig,
  StemName,
  StemsMap,
} from "./types";

const FALLBACK_STEMS: StemsMap = {
  vocals: { azimuth: 0, elevation: 6, distance: 1.35, gain_db: 0.5, motion: "static", speed: 0.05, muted: false, solo: false },
  drums: { azimuth: 180, elevation: 0, distance: 1.75, gain_db: 0, motion: "static", speed: 0.03, muted: false, solo: false },
  bass: { azimuth: 0, elevation: -10, distance: 1.25, gain_db: 0, motion: "static", speed: 0.02, muted: false, solo: false },
  other: { azimuth: 40, elevation: 10, distance: 1.6, gain_db: 0, motion: "pendulum", speed: 0.04, muted: false, solo: false },
};

export function App() {
  const engineRef = useRef<SpatialEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [kitId, setKitId] = useState<BrandKitId>(() => {
    const saved = localStorage.getItem("sw_brand_kit_light") as BrandKitId | null;
    return saved && BRAND_KITS[saved] ? saved : "harmonic_pulse";
  });
  const activeKit = BRAND_KITS[kitId];

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [presets, setPresets] = useState<Record<string, Preset>>({});
  const [activePreset, setActivePreset] = useState<string>("live_concert");

  const [track, setTrack] = useState<AudioInfo | null>(null);
  const [stems, setStems] = useState<StemsMap>(FALLBACK_STEMS);
  const [selectedStem, setSelectedStem] = useState<StemName>("vocals");
  const [roomType, setRoomType] = useState<RoomType>("concert_hall");
  const [reverbWet, setReverbWet] = useState<number>(0.22);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("binaural_flac");

  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [renderJob, setRenderJob] = useState<JobStatus | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bypass, setBypass] = useState(false);
  const [masterVol, setMasterVol] = useState(0.9);
  const [audioReady, setAudioReady] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    applyBrandKit(activeKit);
    localStorage.setItem("sw_brand_kit_light", kitId);
  }, [activeKit, kitId]);

  useEffect(() => {
    const engine = new SpatialEngine();
    engine.setCallbacks(
      (t, d) => {
        setCurrentTime(t);
        setDuration(d);
      },
      () => {
        setIsPlaying(false);
        setCurrentTime(0);
      }
    );
    engineRef.current = engine;

    getHealth().then(setHealth).catch(() => {});
    getPresets()
      .then((p) => {
        setPresets(p);
        if (p.live_concert) {
          setStems(structuredClone(p.live_concert.stems));
          setRoomType(p.live_concert.room_type);
          setReverbWet(p.live_concert.reverb_wet);
        }
      })
      .catch(() => {});

    return () => {
      engine.stop();
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateConfig(stems, roomType, reverbWet);
  }, [stems, roomType, reverbWet]);

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    setRenderJob(null);
    setAudioReady(false);
    setIsPlaying(false);
    engineRef.current?.stop();

    try {
      setBusyMsg(`Uploading & decoding ${file.name}...`);
      const info = await uploadAudio(file);
      setTrack(info);
      setDuration(info.duration);

      setBusyMsg("Running AI Stem Separation (Vocals, Drums, Bass, Instruments)...");
      const sepJob = await startSeparation(info.track_id);
      const doneSep = await pollJob(sepJob.job_id, (j) => {
        setBusyMsg(j.message || "Separating stems...");
      });

      if (doneSep.status === "failed") {
        throw new Error(doneSep.error || "Stem separation failed");
      }

      setTrack({ ...info, separated: true });
      setBusyMsg("Loading 3D stems into browser HRTF engine...");
      const dur = await engineRef.current!.loadTrack(info.track_id, setBusyMsg);
      setDuration(dur);
      engineRef.current!.updateConfig(stems, roomType, reverbWet);
      setAudioReady(true);
      setBusyMsg(null);
    } catch (err) {
      setBusyMsg(null);
      setErrorMsg(err instanceof Error ? err.message : "Processing failed");
    }
  };

  const applyPreset = (key: string) => {
    const p = presets[key];
    if (!p) return;
    if (bypass) {
      setBypass(false);
      engineRef.current?.setBypass(false);
    }
    setActivePreset(key);
    setStems(structuredClone(p.stems));
    setRoomType(p.room_type);
    setReverbWet(p.reverb_wet);
  };

  const updateStem = (s: StemName, patch: Partial<StemConfig>) => {
    setActivePreset("");
    setStems((prev) => ({ ...prev, [s]: { ...prev[s], ...patch } }));
  };

  const handleMoveStem = (s: StemName, azimuth: number, distance: number) => {
    if (bypass) {
      setBypass(false);
      engineRef.current?.setBypass(false);
    }
    updateStem(s, { azimuth, distance });
  };

  const handleTogglePlay = async () => {
    if (!engineRef.current || !audioReady) return;
    if (isPlaying) {
      engineRef.current.pause();
      setIsPlaying(false);
    } else {
      await engineRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleExport = async () => {
    if (!track || !track.separated) return;
    setErrorMsg(null);
    try {
      const job = await startRender(track.track_id, {
        stems,
        room_type: roomType,
        reverb_wet: reverbWet,
        output_format: outputFormat,
      });
      setRenderJob(job);
      const done = await pollJob(job.job_id, (j) => setRenderJob(j), 600);
      if (done.status === "failed") {
        setErrorMsg(done.error || "Render failed");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed");
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col transition-colors duration-500"
      style={{ backgroundColor: "var(--sw-bg)", color: "var(--sw-text)" }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void handleFile(f);
      }}
    >
      {/* Header */}
      <header
        className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-3.5 backdrop-blur"
        style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)" }}
      >
        <div className="flex items-center gap-3">
          <div className="animate-acoustic">
            <SurroundWaveLogo
              accentColor={activeKit.accent}
              secondaryColor={activeKit.accent2}
              size={40}
            />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-zinc-900">Surround Wave</h1>
            <p className="text-xs text-zinc-500">
              AI Stem 3D Direct-HRTF Studio • Lossless 24-bit FLAC
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Brand Kit Selector */}
          <div
            className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 shadow-xs"
            style={{ borderColor: "var(--sw-border)", backgroundColor: "#ffffff" }}
            title={activeKit.psychology}
          >
            <Palette className="h-3.5 w-3.5 text-zinc-500" />
            <select
              value={kitId}
              onChange={(e) => setKitId(e.target.value as BrandKitId)}
              className="bg-transparent text-xs font-medium text-zinc-800 outline-none cursor-pointer"
            >
              {Object.values(BRAND_KITS).map((kit) => (
                <option key={kit.id} value={kit.id}>
                  {kit.name} — {kit.subtitle}
                </option>
              ))}
            </select>
          </div>

          {health && (
            <div
              className="hidden xl:flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs text-zinc-600 shadow-xs"
              style={{ borderColor: "var(--sw-border)", backgroundColor: "#ffffff" }}
            >
              <Cpu className="h-3.5 w-3.5" style={{ color: activeKit.accent }} />
              <span>
                {health.hardware?.gpu_name
                  ? `${health.hardware.gpu_name} (${health.hardware.vram_gb} GB)`
                  : `CPU (${health.hardware?.cpu_cores ?? "?"} cores)`}
              </span>
              <span className="text-zinc-300">•</span>
              <span>{health.hardware?.ram_gb ? `${health.hardware.ram_gb} GB RAM` : ""}</span>
              <span className="text-zinc-300">•</span>
              <span>SOFA {health.hrtf_ready ? "Ready" : "Missing"}</span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".flac,.mp3,.wav,.ogg,.m4a,.aac,.opus"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition hover:brightness-110"
            style={{ backgroundColor: activeKit.accent, color: activeKit.accentText }}
          >
            <Upload className="h-4 w-4" />
            Load FLAC / MP3
          </button>
        </div>
      </header>

      {/* Main Studio Grid */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-3 sm:gap-5 sm:p-5 lg:grid-cols-12">
        {/* Left: 3D Stage + Harmonic Wave Visualizer + Transport */}
        <section className="flex min-w-0 flex-col gap-3.5 lg:col-span-7">
          <div className="relative aspect-[4/3] min-h-[280px] sm:aspect-[16/10] lg:aspect-auto lg:h-[min(58vh,520px)]">
            <Stage3D
              stems={stems}
              selectedStem={selectedStem}
              currentTime={currentTime}
              isPlaying={isPlaying}
              bypass={bypass}
              kit={activeKit}
              onSelectStem={setSelectedStem}
              onMoveStem={handleMoveStem}
            />

            {(busyMsg || dragActive || !track) && (
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center rounded-2xl transition ${
                  dragActive
                    ? "border-2 border-dashed bg-white/85 backdrop-blur-sm"
                    : busyMsg
                    ? "bg-white/80 backdrop-blur-sm"
                    : "pointer-events-none"
                }`}
                style={dragActive ? { borderColor: activeKit.accent } : undefined}
              >
                {busyMsg ? (
                  <div
                    className="flex flex-col items-center gap-3 rounded-2xl border bg-white/95 px-6 py-5 text-center shadow-xl"
                    style={{ borderColor: "var(--sw-border)" }}
                  >
                    <Loader2 className="h-8 w-8 animate-spin" style={{ color: activeKit.accent }} />
                    <p className="text-sm font-medium text-zinc-900">{busyMsg}</p>
                  </div>
                ) : !track ? (
                  <div
                    className="pointer-events-auto flex flex-col items-center gap-3 rounded-2xl border bg-white/95 px-8 py-6 text-center shadow-xl backdrop-blur"
                    style={{ borderColor: "var(--sw-border)" }}
                  >
                    <Headphones className="h-10 w-10" style={{ color: activeKit.accent }} />
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">Drop a FLAC or MP3 song here</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        AI splits Vocals, Drums, Bass &amp; Instruments into an open 3D acoustic room
                      </p>
                    </div>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-1 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition hover:brightness-110"
                      style={{ backgroundColor: activeKit.accent, color: activeKit.accentText }}
                    >
                      Choose Audio File
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <WaveVisualizer
            analyser={engineRef.current?.getAnalyser() ?? null}
            isPlaying={isPlaying}
            accentColor={activeKit.accent}
            secondaryColor={activeKit.accent2}
          />

          <TransportBar
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            bypass={bypass}
            masterVolume={masterVol}
            disabled={!audioReady}
            onTogglePlay={() => void handleTogglePlay()}
            onSeek={(s) => engineRef.current?.seek(s)}
            onToggleBypass={() => {
              const next = !bypass;
              setBypass(next);
              engineRef.current?.setBypass(next);
            }}
            onVolumeChange={(v) => {
              setMasterVol(v);
              engineRef.current?.setMasterVolume(v);
            }}
          />

          {errorMsg && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}
        </section>

        {/* Right: Track Info, Presets, Stem Controls, Room & Export */}
        <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          {track && (
            <div
              className="flex items-center gap-3.5 rounded-2xl border p-3.5 shadow-sm"
              style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)" }}
            >
              {track.has_cover_art ? (
                <img
                  src={coverUrl(track.track_id)}
                  alt="Cover"
                  className="h-14 w-14 rounded-xl object-cover border border-zinc-200"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-zinc-100">
                  <Disc3 className="h-7 w-7" style={{ color: activeKit.accent }} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-zinc-900">{track.filename}</p>
                <p className="mt-0.5 font-mono text-xs text-zinc-500">
                  {(track.sample_rate / 1000).toFixed(1)} kHz • {track.bit_depth}-bit • {track.channels}ch
                </p>
              </div>
            </div>
          )}

          {/* Presets */}
          <div
            className="rounded-2xl border p-4 shadow-sm"
            style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)" }}
          >
            <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <Sparkles className="h-3.5 w-3.5" style={{ color: activeKit.accent }} />
              <span>3D Soundstage Presets</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(presets).map(([key, p]) => (
                <button
                  key={key}
                  onClick={() => applyPreset(key)}
                  className="rounded-xl border px-3 py-2 text-left transition"
                  style={
                    activePreset === key
                      ? { borderColor: activeKit.accent, backgroundColor: "rgba(217, 119, 6, 0.09)", color: "#18181b" }
                      : { borderColor: "var(--sw-border)", backgroundColor: "rgba(0,0,0,0.02)", color: "#3f3f46" }
                  }
                >
                  <div className="text-xs font-semibold">{p.label}</div>
                </button>
              ))}
            </div>
          </div>

          <StemControls
            stems={stems}
            selectedStem={selectedStem}
            onSelectStem={setSelectedStem}
            onChangeStem={updateStem}
          />

          {/* Room Acoustics & Lossless Export */}
          <div
            className="flex flex-col gap-3 rounded-2xl border p-4 shadow-sm"
            style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)" }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-800">Virtual Room Acoustics</span>
              <span className="font-mono font-semibold" style={{ color: activeKit.accent }}>
                {Math.round(reverbWet * 100)}% Wet
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(["dry", "studio", "concert_hall", "cathedral"] as RoomType[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setRoomType(r)}
                  className="rounded-lg py-1.5 text-xs font-medium capitalize transition"
                  style={
                    roomType === r
                      ? { backgroundColor: activeKit.accent, color: activeKit.accentText }
                      : { backgroundColor: "rgba(0,0,0,0.05)", color: "#3f3f46" }
                  }
                >
                  {r.replace("_", " ")}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={0.5}
              step={0.01}
              value={reverbWet}
              onChange={(e) => setReverbWet(Number(e.target.value))}
              style={{ accentColor: activeKit.accent }}
            />

            <div className="mt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-t pt-3" style={{ borderColor: "var(--sw-border)" }}>
              <select
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                className="min-w-0 flex-1 rounded-xl border bg-white px-3 py-2 text-xs text-zinc-800 outline-none"
                style={{ borderColor: "var(--sw-border)" }}
              >
                <option value="binaural_flac">Binaural 3D FLAC (Headphones)</option>
                <option value="surround_5_1_flac">5.1 Surround FLAC (Speakers)</option>
              </select>

              <button
                disabled={!track?.separated || renderJob?.status === "running" || renderJob?.status === "queued"}
                onClick={() => void handleExport()}
                className="flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition hover:brightness-110 disabled:opacity-40"
                style={{
                  background: `linear-gradient(135deg, ${activeKit.accent}, ${activeKit.accent2})`,
                  color: activeKit.accentText,
                }}
              >
                {renderJob?.status === "running" || renderJob?.status === "queued" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Export 24-bit FLAC
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <FolderOutput className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                Saved cleanly to <code className="font-semibold text-zinc-700">output_music/</code> (separate from input)
              </span>
            </div>

            {renderJob && (
              <div
                className="min-w-0 overflow-hidden rounded-xl border bg-zinc-50 px-3 py-2 text-xs"
                style={{ borderColor: "var(--sw-border)" }}
              >
                <div className="flex items-center justify-between gap-2 text-zinc-700">
                  <span className="truncate">{renderJob.message}</span>
                  <span className="shrink-0 font-mono font-semibold" style={{ color: activeKit.accent }}>
                    {Math.round(renderJob.progress * 100)}%
                  </span>
                </div>
                {renderJob.status === "completed" && renderJob.output_filename && (
                  <a
                    href={downloadUrl(renderJob.job_id)}
                    download={renderJob.output_filename}
                    title={renderJob.output_filename}
                    className="mt-2 flex min-w-0 items-center gap-1.5 font-semibold text-emerald-700 hover:underline"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Download {renderJob.output_filename}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}

export default App;
