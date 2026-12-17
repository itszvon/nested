/**
 * Per-user app and editor preferences, stored as jsonb on the profile so they
 * follow the account across devices.
 */

import { isThemeId, type ThemeId } from "./themes";

export type EditorFont = "geist" | "jetbrains" | "system";
export type SpellLanguage = "auto" | "en" | "en-GB" | "es" | "fr" | "de";

export type EditorSettings = {
  theme: ThemeId;
  tabSize: 2 | 4;
  fontSize: number;
  fontFamily: EditorFont;
  wordWrap: boolean;
  lineNumbers: boolean;
  highlightActiveLine: boolean;
  indentGuides: boolean;
  rainbowBrackets: boolean;
  spellcheck: boolean;
  spellLanguage: SpellLanguage;
};

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: "ember",
  tabSize: 2,
  fontSize: 13,
  fontFamily: "geist",
  wordWrap: false,
  lineNumbers: true,
  highlightActiveLine: true,
  indentGuides: true,
  rainbowBrackets: true,
  spellcheck: true,
  spellLanguage: "auto",
};

export const FONT_SIZES = [12, 13, 14, 15, 16, 18];

export const EDITOR_FONTS: Array<{ id: EditorFont; label: string }> = [
  { id: "geist", label: "Geist Mono" },
  { id: "jetbrains", label: "JetBrains Mono" },
  { id: "system", label: "System monospace" },
];

export const SPELL_LANGUAGES: Array<{ id: SpellLanguage; label: string }> = [
  { id: "auto", label: "Browser default" },
  { id: "en", label: "English" },
  { id: "en-GB", label: "English (UK)" },
  { id: "es", label: "Spanish" },
  { id: "fr", label: "French" },
  { id: "de", label: "German" },
];

/** CSS font stack for the editor, resolved against fonts loaded in layout.tsx. */
export function fontStack(font: EditorFont): string {
  if (font === "jetbrains") return "var(--font-jetbrains), ui-monospace, monospace";
  if (font === "system") return "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  return "var(--font-geist-mono), ui-monospace, monospace";
}

export function readSettings(raw: unknown): EditorSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;
  const value = raw as Partial<EditorSettings>;

  const font = EDITOR_FONTS.some((option) => option.id === value.fontFamily)
    ? (value.fontFamily as EditorFont)
    : DEFAULT_SETTINGS.fontFamily;
  const spell = SPELL_LANGUAGES.some((option) => option.id === value.spellLanguage)
    ? (value.spellLanguage as SpellLanguage)
    : DEFAULT_SETTINGS.spellLanguage;

  return {
    theme: isThemeId(value.theme) ? value.theme : DEFAULT_SETTINGS.theme,
    tabSize: value.tabSize === 4 ? 4 : 2,
    fontSize:
      typeof value.fontSize === "number" && FONT_SIZES.includes(value.fontSize)
        ? value.fontSize
        : DEFAULT_SETTINGS.fontSize,
    fontFamily: font,
    wordWrap: value.wordWrap === true,
    lineNumbers: value.lineNumbers !== false,
    highlightActiveLine: value.highlightActiveLine !== false,
    indentGuides: value.indentGuides !== false,
    rainbowBrackets: value.rainbowBrackets !== false,
    spellcheck: value.spellcheck !== false,
    spellLanguage: spell,
  };
}
