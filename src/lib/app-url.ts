/**
 * Canonical URLs for the workspace.
 *
 * The open file lives in the path (`/app/<fileId>`) rather than a query
 * parameter, and the query is reserved for state around it: split view,
 * versions, diff, line target and cache-busting reloads.
 */

export type AppUrlOptions = {
  file?: string | null;
  split?: string | null;
  versions?: boolean;
  diff?: boolean;
  line?: number | string | null;
  reload?: string | number | null;
};

export function appUrl({
  file,
  split,
  versions,
  diff,
  line,
  reload,
}: AppUrlOptions = {}): string {
  const path = file ? `/app/${file}` : "/app";
  const params = new URLSearchParams();

  if (split && split !== file) params.set("s", split);
  if (versions) params.set("versions", "1");
  if (diff) params.set("diff", "1");
  if (line !== null && line !== undefined && line !== "") params.set("line", String(line));
  if (reload !== null && reload !== undefined) params.set("r", String(reload));

  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/** True when a path segment looks like a file id we should route on. */
export function isFileId(value: string | undefined): value is string {
  return Boolean(value && /^[0-9a-f-]{36}$/i.test(value));
}
