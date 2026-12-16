export type BrandKitId =
  | "harmonic_pulse"
  | "deep_resonance"
  | "analog_vinyl"
  | "sub_bass_neon";

export interface BrandKit {
  id: BrandKitId;
  name: string;
  subtitle: string;
  psychology: string;
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  accentText: string;
  fontSans: string;
  fontMono: string;
  stageBgTop: string;
  stageBgBottom: string;
  threeFog: number;
  threeRing: number;
  threeGridMajor: number;
  threeGridMinor: number;
}

export const BRAND_KITS: Record<BrandKitId, BrandKit> = {
  harmonic_pulse: {
    id: "harmonic_pulse",
    name: "Harmonic Pulse",
    subtitle: "Daylight Studio",
    psychology: "Warm alabaster & mastering amber — evokes open analog studio presence and clarity.",
    bg: "#f6f4ef",
    surface: "rgba(255, 255, 255, 0.92)",
    border: "#e4dfd5",
    text: "#18181b",
    muted: "#52525b",
    accent: "#d97706",
    accent2: "#0284c7",
    accentText: "#ffffff",
    fontSans: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif',
    fontMono: '"JetBrains Mono", ui-monospace, monospace',
    stageBgTop: "#fcfbf8",
    stageBgBottom: "#efeae0",
    threeFog: 0xf2eee5,
    threeRing: 0xd97706,
    threeGridMajor: 0xd6d0c4,
    threeGridMinor: 0xe8e3d9,
  },
  deep_resonance: {
    id: "deep_resonance",
    name: "Deep Resonance",
    subtitle: "Crisp Acoustic",
    psychology: "Cool ice-slate & spatial teal — evokes open concert hall clarity and focus.",
    bg: "#f1f5f9",
    surface: "rgba(255, 255, 255, 0.92)",
    border: "#cbd5e1",
    text: "#0f172a",
    muted: "#475569",
    accent: "#0284c7",
    accent2: "#6366f1",
    accentText: "#ffffff",
    fontSans: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    fontMono: '"JetBrains Mono", ui-monospace, monospace',
    stageBgTop: "#f8fafc",
    stageBgBottom: "#e2e8f0",
    threeFog: 0xeef2f6,
    threeRing: 0x0284c7,
    threeGridMajor: 0xcbd5e1,
    threeGridMinor: 0xe2e8f0,
  },
  analog_vinyl: {
    id: "analog_vinyl",
    name: "Analog Vinyl",
    subtitle: "Warm Lounge",
    psychology: "Cream linen & terracotta copper — evokes warm tube amps and vinyl listening rooms.",
    bg: "#faf5f0",
    surface: "rgba(255, 252, 248, 0.92)",
    border: "#eadcd0",
    text: "#291d16",
    muted: "#6b5446",
    accent: "#ea580c",
    accent2: "#b45309",
    accentText: "#ffffff",
    fontSans: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    fontMono: '"JetBrains Mono", ui-monospace, monospace',
    stageBgTop: "#fdf9f5",
    stageBgBottom: "#f2e7dc",
    threeFog: 0xf6ede4,
    threeRing: 0xea580c,
    threeGridMajor: 0xe2d2c3,
    threeGridMinor: 0xf0e5da,
  },
  sub_bass_neon: {
    id: "sub_bass_neon",
    name: "Sub-Bass Precision",
    subtitle: "Modern Lab",
    psychology: "Clean studio white & emerald/rose — evokes modern DSP precision and energetic clarity.",
    bg: "#f4f6f8",
    surface: "rgba(255, 255, 255, 0.92)",
    border: "#dce1e8",
    text: "#111827",
    muted: "#4b5563",
    accent: "#059669",
    accent2: "#e11d48",
    accentText: "#ffffff",
    fontSans: '"Chakra Petch", ui-sans-serif, system-ui, sans-serif',
    fontMono: '"JetBrains Mono", ui-monospace, monospace',
    stageBgTop: "#ffffff",
    stageBgBottom: "#e9edf2",
    threeFog: 0xf0f3f7,
    threeRing: 0x059669,
    threeGridMajor: 0xcfd6e0,
    threeGridMinor: 0xe4e9f0,
  },
};

export function applyBrandKit(kit: BrandKit) {
  const root = document.documentElement;
  root.style.setProperty("--sw-bg", kit.bg);
  root.style.setProperty("--sw-surface", kit.surface);
  root.style.setProperty("--sw-border", kit.border);
  root.style.setProperty("--sw-text", kit.text);
  root.style.setProperty("--sw-muted", kit.muted);
  root.style.setProperty("--sw-accent", kit.accent);
  root.style.setProperty("--sw-accent-2", kit.accent2);
  root.style.setProperty("--sw-accent-text", kit.accentText);
  root.style.setProperty("--sw-font-sans", kit.fontSans);
  root.style.setProperty("--sw-font-mono", kit.fontMono);
}
