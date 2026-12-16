/**
 * Colour themes for the app shell and editor.
 *
 * The actual values live in `globals.css` under `[data-theme="<id>"]`; this
 * module is the single list the settings UI and the editor read, so a theme
 * cannot be offered in one place and missing in another.
 */

export type ThemeId = "ember" | "slate" | "forest" | "plum" | "mono" | "paper";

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
    hint: "No colour at all. Highest contrast.",
    light: false,
    swatch: ["#0b0b0b", "#ececec", "#8a8a8a"],
  },
  {
    id: "paper",
    label: "Paper",
    hint: "Light background, warm ink, rust accent.",
    light: true,
    swatch: ["#f5f2ea", "#20201d", "#a8442f"],
  },
];

const IDS = new Set<string>(THEMES.map((theme) => theme.id));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && IDS.has(value);
}

export function isLightTheme(theme: ThemeId): boolean {
  return THEMES.find((candidate) => candidate.id === theme)?.light ?? false;
}
