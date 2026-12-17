/**
 * Recently opened files, per device. The URL already carries the open file;
 * this only powers the "recent" list in the command palette, so losing it is
 * harmless.
 */

const KEY = "nested.recentFiles";
const MAX = 8;

export function getRecentFiles(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function pushRecentFile(id: string): void {
  try {
    const next = [id, ...getRecentFiles().filter((entry) => entry !== id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage disabled: recents are a convenience, not state.
  }
}
