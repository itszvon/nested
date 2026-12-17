/**
 * Colour themes for the app shell and editor.
 *
 * The actual values live in `globals.css` under `[data-theme="<id>"]`; this
 * module is the single list the settings UI and the editor read, so a theme
 * cannot be offered in one place and missing in another.
 */

export type ThemeId =
  | "ember"
  | "slate"
  | "forest"
  | "plum"
  | "mono"
  | "neon"
  | "cyber"
  | "crt"
  | "ice"
  | "crimson"
  | "vapor"
  | "contrast"
  | "paper"
  | "sepia"
  | "mint"
  | "sky";

export type ThemeInfo = {
  id: ThemeId;
  label: string;
  hint: string;
  /** True for themes with a light background. */
  light: boolean;
  /** Ground, ink and accent, for the picker swatch. */
  swatch: [string, string, string];
};

export const THEMES: ThemeInfo[] = [
  {
    id: "ember",
    label: "Ember",
    hint: "Warm black and rust. The default.",
    light: false,
    swatch: ["#0a0c0b", "#e9e7e1", "#a8442f"],
  },
  {
    id: "slate",
    label: "Slate",
    hint: "Cool blue-grey with a steel accent.",
    light: false,
    swatch: ["#0b0f14", "#e6ecf2", "#2f6fa8"],
  },
  {
    id: "forest",
    label: "Forest",
    hint: "Deep green with a moss accent.",
    light: false,
    swatch: ["#0a0f0b", "#e7ece6", "#3f7f4f"],
  },
  {
    id: "plum",
    label: "Plum",
    hint: "Violet ink on a near-black field.",
    light: false,
    swatch: ["#0d0a12", "#ece7f2", "#7a4fa8"],
  },
  {
    id: "mono",
    label: "Mono",
    hint: "No colour at all. Quiet greys.",
    light: false,
    swatch: ["#0b0b0b", "#ececec", "#8a8a8a"],
  },
  {
    id: "neon",
    label: "Neon",
    hint: "Pure black and electric lime.",
    light: false,
    swatch: ["#000000", "#e8ffe8", "#39ff14"],
  },
  {
    id: "cyber",
    label: "Cyber",
    hint: "Black, magenta and cyan.",
    light: false,
    swatch: ["#05040a", "#eef2ff", "#ff2d95"],
  },
  {
    id: "crt",
    label: "CRT",
    hint: "Amber phosphor on a dark tube.",
    light: false,
    swatch: ["#0a0700", "#ffd28a", "#ff9900"],
  },
  {
    id: "ice",
    label: "Ice",
    hint: "Navy depth, electric blue accent.",
    light: false,
    swatch: ["#04101c", "#e2f3ff", "#2e9bff"],
  },
  {
    id: "crimson",
    label: "Crimson",
    hint: "Black and blood red. Loud.",
    light: false,
    swatch: ["#0c0404", "#f7e9e9", "#e11d2f"],
  },
  {
    id: "vapor",
    label: "Vapor",
    hint: "Indigo ground, pink-violet accent.",
    light: false,
    swatch: ["#0b0718", "#f0e9ff", "#a855f7"],
  },
  {
    id: "contrast",
    label: "Contrast",
    hint: "Pure black and white with yellow focus.",
    light: false,
    swatch: ["#000000", "#ffffff", "#ffd400"],
  },
  {
    id: "paper",
    label: "Paper",
    hint: "Light background, warm ink, rust accent.",
    light: true,
    swatch: ["#f5f2ea", "#20201d", "#a8442f"],
  },
  {
    id: "sepia",
    label: "Sepia",
    hint: "Old paper, brown ink, sienna accent.",
    light: true,
    swatch: ["#f2e8d5", "#3a2f21", "#a0522d"],
  },
  {
    id: "mint",
    label: "Mint",
    hint: "Pale green paper with emerald ink.",
    light: true,
    swatch: ["#eef7f1", "#14251a", "#0f9d58"],
  },
  {
    id: "sky",
    label: "Sky",
    hint: "Pale blue paper with a navy accent.",
    light: true,
    swatch: ["#eef4fb", "#122031", "#1f6feb"],
  },
];

const IDS = new Set<string>(THEMES.map((theme) => theme.id));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && IDS.has(value);
}

export function isLightTheme(theme: ThemeId): boolean {
  return THEMES.find((candidate) => candidate.id === theme)?.light ?? false;
}
