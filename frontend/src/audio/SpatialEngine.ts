import { originalUrl, stemUrl } from "../api/client";
import type { RoomType, StemConfig, StemName, StemsMap } from "../types";

const STEM_ORDER: StemName[] = ["vocals", "drums", "bass", "other"];

export function computeTrajectoryAngles(
  cfg: StemConfig,
  t: number
): { azimuth: number; elevation: number } {
  const az0 = cfg.azimuth;
  const el0 = cfg.elevation;
  const spd = cfg.speed;

  if (cfg.motion === "orbit_cw") {
    return { azimuth: az0 - 360 * spd * t, elevation: el0 };
  }
  if (cfg.motion === "orbit_ccw") {
    return { azimuth: az0 + 360 * spd * t, elevation: el0 };
  }
  if (cfg.motion === "pendulum") {
    return { azimuth: az0 + 75 * Math.sin(2 * Math.PI * spd * t), elevation: el0 };
  }
  if (cfg.motion === "figure8") {
    return {
      azimuth: az0 + 90 * Math.sin(2 * Math.PI * spd * t),
      elevation: Math.max(-45, Math.min(60, el0 + 18 * Math.sin(4 * Math.PI * spd * t))),
    };
  }
  return { azimuth: az0, elevation: el0 };
}

export function sphericalToCartesian(
  azimuthDeg: number,
  elevationDeg: number,
  distance: number
): { x: number; y: number; z: number } {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  return {
    x: -distance * Math.cos(el) * Math.sin(az),
    y: distance * Math.sin(el),
    z: -distance * Math.cos(el) * Math.cos(az),
  };
}

export class SpatialEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  private stemBuffers: Partial<Record<StemName, AudioBuffer>> = {};
  private originalBuffer: AudioBuffer | null = null;

  private stemNodes: Partial<
    Record<StemName, { source?: AudioBufferSourceNode; gain: GainNode; panner: PannerNode }>
  > = {};
  private originalSource: AudioBufferSourceNode | null = null;
  private originalGain: GainNode | null = null;

  private isPlaying = false;
  private startTimeCtx = 0;
  private offsetSec = 0;
  private durationSec = 0;
  private bypass = false;
  private masterVolume = 0.9;
  private roomType: RoomType = "concert_hall";
  private reverbWet = 0.22;
  private stemsConfig: StemsMap | null = null;
  private rafId: number | null = null;
  private onTimeUpdate?: (timeSec: number, durationSec: number) => void;
  private onEnded?: () => void;

  setCallbacks(onTimeUpdate: (t: number, d: number) => void, onEnded: () => void) {
    this.onTimeUpdate = onTimeUpdate;
    this.onEnded = onEnded;
  }

  private ensureContext() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -2.0;
      this.compressor.knee.value = 6.0;
      this.compressor.ratio.value = 4.0;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.15;

      this.dryBus = this.ctx.createGain();
      this.wetBus = this.ctx.createGain();
      this.convolver = this.ctx.createConvolver();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.82;

      this.dryBus.connect(this.compressor);
      this.wetBus.connect(this.convolver);
      this.convolver.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Standard Web Audio listener orientation: facing -Z, up +Y
      const listener = this.ctx.listener;
      if (listener.forwardX) {
        listener.forwardX.value = 0;
        listener.forwardY.value = 0;
        listener.forwardZ.value = -1;
        listener.upX.value = 0;
        listener.upY.value = 1;
        listener.upZ.value = 0;
      }

      this.rebuildRoomIR(this.roomType);
      this.applyReverbGain();
    }
  }

  private rebuildRoomIR(room: RoomType) {
    if (!this.ctx || !this.convolver) return;
    if (room === "dry") {
      const buf = this.ctx.createBuffer(2, 64, this.ctx.sampleRate);
      this.convolver.buffer = buf;
      return;
    }
    const specs: Record<string, number> = {
      studio: 0.65,
      concert_hall: 1.45,
      cathedral: 2.35,
    };
    const rt60 = specs[room] ?? 1.45;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(rt60 * sr);
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const fade = Math.min(1, t / 0.03);
        const env = Math.exp((-6.9 * t) / rt60) * fade;
        data[i] = (Math.random() * 2 - 1) * env * 0.25;
      }
    }
    this.convolver.buffer = buf;
  }

  private applyReverbGain() {
    if (!this.dryBus || !this.wetBus || !this.ctx) return;
    const now = this.ctx.currentTime;
    const wet = this.roomType === "dry" || this.bypass ? 0 : this.reverbWet * 0.55;
    this.dryBus.gain.setTargetAtTime(1.0, now, 0.03);
    this.wetBus.gain.setTargetAtTime(wet, now, 0.03);
  }

  async loadTrack(trackId: string, onProgress?: (msg: string) => void): Promise<number> {
    this.stop();
    this.ensureContext();
    const ctx = this.ctx!;

    this.stemBuffers = {};
    this.originalBuffer = null;

    // Disconnect previous stem/original nodes if reloading a new track
    for (const s of STEM_ORDER) {
      const prev = this.stemNodes[s];
      if (prev) {
        prev.gain.disconnect();
        prev.panner.disconnect();
      }
    }
    this.stemNodes = {};
    if (this.originalGain) {
      this.originalGain.disconnect();
      this.originalGain = null;
    }

    const fetchDecode = async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch ${url}`);
      const arr = await res.arrayBuffer();
      return ctx.decodeAudioData(arr);
    };

    onProgress?.("Loading separated stems into Web Audio 3D engine...");
    const results = await Promise.all([
      ...STEM_ORDER.map((s) => fetchDecode(stemUrl(trackId, s))),
      fetchDecode(originalUrl(trackId)),
    ]);

    STEM_ORDER.forEach((s, idx) => {
      this.stemBuffers[s] = results[idx];
    });
    this.originalBuffer = results[4];
    this.durationSec = this.originalBuffer.duration;
    this.offsetSec = 0;

    // Create persistent per-stem Gain + Panner nodes ("Front Spine": bass & drums stay punchy!)
    for (const s of STEM_ORDER) {
      const panner = ctx.createPanner();
      panner.panningModel = s === "bass" || s === "drums" ? "equalpower" : "HRTF";
      panner.distanceModel = "inverse";
      panner.refDistance = 1.25;
      panner.maxDistance = 10;
      panner.rolloffFactor = s === "bass" ? 0.0 : 0.45;

      const gain = ctx.createGain();
      gain.connect(panner);
      panner.connect(this.dryBus!);
      if (s !== "bass") {
        panner.connect(this.wetBus!);
      }
      this.stemNodes[s] = { gain, panner };
    }

    this.originalGain = ctx.createGain();
    this.originalGain.connect(this.compressor!);

    this.syncBypassGains();
    return this.durationSec;
  }

  updateConfig(stems: StemsMap, roomType: RoomType, reverbWet: number) {
    this.stemsConfig = stems;
    if (roomType !== this.roomType) {
      this.roomType = roomType;
      this.rebuildRoomIR(roomType);
    }
    this.reverbWet = reverbWet;
    this.applyReverbGain();
    this.syncStemParams(this.getCurrentTime());
  }

  setBypass(bypass: boolean) {
    this.bypass = bypass;
    this.syncBypassGains();
    this.applyReverbGain();
  }

  setMasterVolume(vol: number) {
    this.masterVolume = vol;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.02);
    }
  }

  private syncBypassGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.originalGain) {
      this.originalGain.gain.setTargetAtTime(this.bypass ? 1 : 0, now, 0.03);
    }
    this.syncStemParams(this.getCurrentTime());
  }

  private syncStemParams(t: number) {
    if (!this.ctx || !this.stemsConfig) return;
    const now = this.ctx.currentTime;
    const anySolo = STEM_ORDER.some((s) => this.stemsConfig![s].solo);

    for (const s of STEM_ORDER) {
      const node = this.stemNodes[s];
      const cfg = this.stemsConfig[s];
      if (!node || !cfg) continue;

      const active = !this.bypass && !cfg.muted && (!anySolo || cfg.solo);
      const linearGain = active ? Math.pow(10, cfg.gain_db / 20) : 0;
      node.gain.gain.setTargetAtTime(linearGain, now, 0.025);

      const { azimuth, elevation } = computeTrajectoryAngles(cfg, t);
      const pos = sphericalToCartesian(azimuth, elevation, cfg.distance);

      if (node.panner.positionX) {
        node.panner.positionX.setTargetAtTime(pos.x, now, 0.025);
        node.panner.positionY.setTargetAtTime(pos.y, now, 0.025);
        node.panner.positionZ.setTargetAtTime(pos.z, now, 0.025);
      } else {
        node.panner.setPosition(pos.x, pos.y, pos.z);
      }
    }
  }

  async play(fromSec?: number) {
    if (!this.ctx || !this.originalBuffer) return;
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
    this.stopSourcesOnly();

    const startOffset = Math.max(0, Math.min(fromSec ?? this.offsetSec, this.durationSec - 0.05));
    this.offsetSec = startOffset;
    this.startTimeCtx = this.ctx.currentTime - startOffset;

    for (const s of STEM_ORDER) {
      const buf = this.stemBuffers[s];
      const node = this.stemNodes[s];
      if (!buf || !node) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(node.gain);
      src.start(0, startOffset);
      node.source = src;
    }

    const origSrc = this.ctx.createBufferSource();
    origSrc.buffer = this.originalBuffer;
    origSrc.connect(this.originalGain!);
    origSrc.start(0, startOffset);
    origSrc.onended = () => {
      if (this.isPlaying && this.getCurrentTime() >= this.durationSec - 0.15) {
        this.isPlaying = false;
        this.offsetSec = 0;
        this.stopRaf();
        this.onEnded?.();
      }
    };
    this.originalSource = origSrc;

    this.isPlaying = true;
    this.syncBypassGains();
    this.startRaf();
  }

  pause() {
    if (!this.isPlaying) return;
    this.offsetSec = this.getCurrentTime();
    this.isPlaying = false;
    this.stopSourcesOnly();
    this.stopRaf();
  }

  seek(sec: number) {
    const clamped = Math.max(0, Math.min(sec, this.durationSec));
    this.offsetSec = clamped;
    if (this.isPlaying) {
      void this.play(clamped);
    } else {
      this.syncStemParams(clamped);
      this.onTimeUpdate?.(clamped, this.durationSec);
    }
  }

  stop() {
    this.isPlaying = false;
    this.offsetSec = 0;
    this.stopSourcesOnly();
    this.stopRaf();
  }

  private stopSourcesOnly() {
    for (const s of STEM_ORDER) {
      const node = this.stemNodes[s];
      if (node?.source) {
        try {
          node.source.stop();
          node.source.disconnect();
        } catch {
          // ignore already stopped
        }
        node.source = undefined;
      }
    }
    if (this.originalSource) {
      try {
        this.originalSource.onended = null;
        this.originalSource.stop();
        this.originalSource.disconnect();
      } catch {
        // ignore
      }
      this.originalSource = null;
    }
  }

  getCurrentTime(): number {
    if (!this.ctx || !this.isPlaying) return this.offsetSec;
    return Math.min(this.durationSec, Math.max(0, this.ctx.currentTime - this.startTimeCtx));
  }

  getPlaying(): boolean {
    return this.isPlaying;
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  private startRaf() {
    this.stopRaf();
    const tick = () => {
      if (!this.isPlaying) return;
      const t = this.getCurrentTime();
      this.syncStemParams(t);
      this.onTimeUpdate?.(t, this.durationSec);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopRaf() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
