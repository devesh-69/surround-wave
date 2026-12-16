import type { AudioInfo, JobStatus, Preset, RenderRequest } from "../types";

const BASE = "/api";

export interface HealthInfo {
  status: string;
  device: string;
  hrtf_ready: boolean;
  input_dir?: string;
  output_dir?: string;
  hardware?: {
    os: string;
    arch: string;
    cpu_cores: number;
    ram_gb: number;
    device: string;
    gpu_name: string | null;
    vram_gb: number;
    ffmpeg_ready: boolean;
  };
}

export async function getHealth(): Promise<HealthInfo> {
  const res = await fetch(`${BASE}/health`);
  if (!res.ok) throw new Error("Backend unreachable");
  return res.json();
}

export async function getPresets(): Promise<Record<string, Preset>> {
  const res = await fetch(`${BASE}/presets`);
  if (!res.ok) throw new Error("Failed to load presets");
  return res.json();
}

export async function uploadAudio(file: File): Promise<AudioInfo> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}/upload`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Upload failed" }));
    throw new Error(err.detail || "Upload failed");
  }
  return res.json();
}

export async function startSeparation(trackId: string): Promise<JobStatus> {
  const res = await fetch(`${BASE}/tracks/${trackId}/separate`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to start separation");
  return res.json();
}

export async function startRender(trackId: string, req: RenderRequest): Promise<JobStatus> {
  const res = await fetch(`${BASE}/tracks/${trackId}/render`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Render failed" }));
    throw new Error(err.detail || "Render failed");
  }
  return res.json();
}

export async function getJob(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${BASE}/jobs/${jobId}`);
  if (!res.ok) throw new Error("Failed to check job");
  return res.json();
}

export async function pollJob(
  jobId: string,
  onUpdate: (job: JobStatus) => void,
  intervalMs = 800
): Promise<JobStatus> {
  while (true) {
    const job = await getJob(jobId);
    onUpdate(job);
    if (job.status === "completed" || job.status === "failed") {
      return job;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

export function stemUrl(trackId: string, stem: string): string {
  return `${BASE}/tracks/${trackId}/stems/${stem}`;
}

export function originalUrl(trackId: string): string {
  return `${BASE}/tracks/${trackId}/original`;
}

export function coverUrl(trackId: string): string {
  return `${BASE}/tracks/${trackId}/cover`;
}

export function downloadUrl(jobId: string): string {
  return `${BASE}/download/${jobId}`;
}
