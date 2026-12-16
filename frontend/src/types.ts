export type MotionType = "static" | "orbit_cw" | "orbit_ccw" | "pendulum" | "figure8";
export type RoomType = "dry" | "studio" | "concert_hall" | "cathedral";
export type OutputFormat = "binaural_flac" | "surround_5_1_flac";
export type StemName = "vocals" | "drums" | "bass" | "other";

export interface StemConfig {
  azimuth: number;
  elevation: number;
  distance: number;
  gain_db: number;
  motion: MotionType;
  speed: number;
  muted: boolean;
  solo: boolean;
}

export type StemsMap = Record<StemName, StemConfig>;

export interface Preset {
  label: string;
  description: string;
  room_type: RoomType;
  reverb_wet: number;
  stems: StemsMap;
}

export interface AudioInfo {
  track_id: string;
  filename: string;
  sample_rate: number;
  channels: number;
  bit_depth: number;
  duration: number;
  has_cover_art: boolean;
  separated: boolean;
}

export interface JobStatus {
  job_id: string;
  track_id: string;
  kind: "separate" | "render";
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  message: string;
  output_filename?: string | null;
  error?: string | null;
}

export interface RenderRequest {
  stems: StemsMap;
  room_type: RoomType;
  reverb_wet: number;
  output_format: OutputFormat;
}

export const STEM_META: Record<
  StemName,
  { label: string; color: string; hex: number; description: string }
> = {
  vocals: {
    label: "Vocals",
    color: "#22d3ee",
    hex: 0x22d3ee,
    description: "Lead & backing vocals",
  },
  drums: {
    label: "Drums",
    color: "#f43f5e",
    hex: 0xf43f5e,
    description: "Kick, snare, hats & percussion",
  },
  bass: {
    label: "Bass",
    color: "#a855f7",
    hex: 0xa855f7,
    description: "Sub-bass & bassline",
  },
  other: {
    label: "Instruments",
    color: "#f59e0b",
    hex: 0xf59e0b,
    description: "Guitars, synths, keys & strings",
  },
};
