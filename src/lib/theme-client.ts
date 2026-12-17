/**
 * Browser-side theme application.
 *
 * The theme is stored on the account, but the document has to be painted
 * before the next server render arrives. Keeping a copy in localStorage lets
 * the inline script in the root layout set `data-theme` before first paint and
 * lets Settings repaint instantly, so switching tabs or routes never falls
 * back to the default palette.
 */

export const THEME_STORAGE_KEY = "nested.theme";

export function applyTheme(theme: string): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private mode or a full quota: the server value still applies on load.
  }
}
