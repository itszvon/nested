/**
 * Per-user app and editor preferences, stored as jsonb on the profile so they
 * follow the account across devices.
 */

import { isThemeId, type ThemeId } from "./themes";

export type EditorSettings = {
  theme: ThemeId;
  tabSize: 2 | 4;
  fontSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  highlightActiveLine: boolean;
  indentGuides: boolean;
  rainbowBrackets: boolean;
  spellcheck: boolean;
};

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: "ember",
  tabSize: 2,
  fontSize: 13,
  wordWrap: false,
  lineNumbers: true,
  highlightActiveLine: true,
  indentGuides: true,
  rainbowBrackets: true,
  spellcheck: true,
};

export const FONT_SIZES = [12, 13, 14, 15, 16, 18];

export function readSettings(raw: unknown): EditorSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;
  const value = raw as Partial<EditorSettings>;

  return {
    theme: isThemeId(value.theme) ? value.theme : DEFAULT_SETTINGS.theme,
    tabSize: value.tabSize === 4 ? 4 : 2,
    fontSize:
      typeof value.fontSize === "number" && FONT_SIZES.includes(value.fontSize)
        ? value.fontSize
        : DEFAULT_SETTINGS.fontSize,
    wordWrap: value.wordWrap === true,
    lineNumbers: value.lineNumbers !== false,
    highlightActiveLine: value.highlightActiveLine !== false,
    indentGuides: value.indentGuides !== false,
    rainbowBrackets: value.rainbowBrackets !== false,
    spellcheck: value.spellcheck !== false,
  };
}
