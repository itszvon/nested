"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { appUrl } from "@/lib/app-url";
import { getRecentFiles } from "@/lib/recents";
import type { FileRow, FolderRow } from "@/lib/tree";
import { searchWorkspace, type SearchHit } from "./actions";

type Item = {
  id: string;
  label: string;
  detail: string;
  section: string;
  snippet?: string;
  run: () => void;
};

/** Turns ts_headline's << >> marks into a highlighted span. */
function Snippet({ text }: { text: string }) {
  // Capturing split: even indexes are plain text, odd indexes were wrapped in
  // << >> by ts_headline.
  const parts = text.split(/<<([\s\S]*?)>>/g);

  return (
    <span>
      {parts.map((part, position) =>
        position % 2 === 1 ? (
          <mark key={position} className="bg-accent/25 text-ink">
            {part}
          </mark>
        ) : (
          <span key={position}>{part}</span>
        ),
      )}
    </span>
  );
}

/**
 * Ctrl/Cmd+K. Files and folders filter locally; two or more characters also
 * search names, contents and version history on the server.
 */
export function CommandPalette({ folders, files }: { folders: FolderRow[]; files: FileRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        setQuery("");
        setIndex(0);
        return;
      }
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setRecentIds(getRecentFiles());
  }, [open]);

  // Content search is debounced and only runs while the palette is open.
  useEffect(() => {
    if (!open) return;
    const text = query.trim();
    if (text.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHits([]);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearching(false);
      return;
    }

    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearching(true);
    const timer = window.setTimeout(() => {
      void searchWorkspace(text).then((result) => {
        if (!alive) return;
        setHits(result.ok ? result.hits : []);
        setSearching(false);
      });
    }, 220);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  function openFile(id: string, versions = false) {
    const params = new URLSearchParams(window.location.search);
    const active = document.activeElement as HTMLElement | null;
    if (active?.closest(".cm-editor")) active.blur();
    router.replace(
      appUrl({ file: id, split: params.get("s"), versions, diff: params.get("diff") === "1" }),
      { scroll: false },
    );
    const focusEditor = () =>
      window.dispatchEvent(new CustomEvent("nested:focus-editor", { detail: id }));
    window.setTimeout(focusEditor, 250);
  }

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [];

    for (const file of files) {
      list.push({
        id: `file:${file.id}`,
        label: file.name,
        section: "Files and actions",
        detail: file.kind === "code" ? `file · ${file.language ?? "code"}` : "file · markdown",
        run: () => openFile(file.id),
      });
    }

    for (const folder of folders) {
      list.push({
        id: `folder:${folder.id}`,
        label: folder.name,
        section: "Files and actions",
        detail: folder.parent_id ? "folder" : "project",
        run: () => {
          window.dispatchEvent(new CustomEvent("nested:reveal", { detail: folder.id }));
          router.replace("/app");
        },
      });
    }

    list.push({
      id: "action:settings",
      label: "Open settings",
      section: "Files and actions",
      detail: "action",
      run: () => router.push("/settings"),
    });
    list.push({
      id: "action:shortcuts",
      label: "Cmd shortcuts",
      section: "Files and actions",
      detail: "action",
      run: () => router.push("/settings/shortcuts"),
    });
    list.push({
      id: "action:versions",
      label: "Open versions",
      section: "Files and actions",
      detail: "action",
      run: () => router.push("/settings/versions"),
    });
    list.push({
      id: "action:home",
      label: "Open home page",
      section: "Files and actions",
      detail: "action",
      run: () => router.push("/home"),
    });

    return list;
    // openFile reads the current URL and is stable enough for this list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, folders, router]);

  const recent = useMemo<Item[]>(() => {
    const byId = new Map(files.map((file) => [file.id, file]));
    return recentIds
      .map((id) => byId.get(id))
      .filter((file): file is FileRow => Boolean(file))
      .map((file) => ({
        id: `recent:${file.id}`,
        label: file.name,
        section: "Recent",
        detail: "recent",
        run: () => openFile(file.id),
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentIds, files]);

  const rows = useMemo<Item[]>(() => {
    const needle = query.trim().toLowerCase();

    if (!needle) {
      return [...recent, ...items];
    }

    const names = items.filter((item) => item.label.toLowerCase().includes(needle));
    const content = hits.map<Item>((hit) => ({
      id: `${hit.kind}:${hit.id}`,
      label: hit.name,
      section: "In content",
      detail: hit.kind === "version" ? "version" : "file",
      snippet: hit.snippet,
      run: () => openFile(hit.fileId, hit.kind === "version"),
    }));

    return [...names, ...content];
  }, [items, recent, query, hits]);

  const visible = rows.slice(0, 40);
  const active = Math.min(index, Math.max(0, visible.length - 1));

  function choose(item: Item | undefined) {
    if (!item) return;
    setOpen(false);
    item.run();
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-[15vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="w-[560px] border border-rule-strong bg-panel">
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setIndex((value) => Math.min(value + 1, visible.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setIndex((value) => Math.max(value - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              choose(visible[active]);
            }
          }}
          placeholder="Search names, contents and versions · Ctrl+K"
          aria-label="Search files, contents and commands"
          className="h-11 w-full border-b border-rule bg-ground px-4 text-[13px] text-ink outline-none placeholder:text-ink-faint"
        />

        <div className="max-h-[45vh] overflow-auto py-1">
          {visible.length === 0 ? (
            <p className="px-4 py-3 text-[12px] text-ink-faint">
              {searching ? "Searching…" : "Nothing matches."}
            </p>
          ) : (
            visible.map((item, position) => (
              <div key={item.id}>
                {position === 0 || item.section !== visible[position - 1].section ? (
                  <p className="px-4 pb-1 pt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ink-faint">
                    {item.section}
                  </p>
                ) : null}
                <button
                  type="button"
                  onMouseEnter={() => setIndex(position)}
                  onClick={() => choose(item)}
                  className={[
                    "flex w-full flex-col gap-0.5 px-4 py-1.5 text-left text-[12px]",
                    position === active ? "bg-[var(--color-selected)] text-ink" : "text-ink-dim",
                  ].join(" ")}
                >
                  <span className="flex items-center gap-3">
                    <span className="truncate">{item.label}</span>
                    <span className="ml-auto shrink-0 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                      {item.detail}
                    </span>
                  </span>
                  {item.snippet ? (
                    <span className="line-clamp-1 text-[10px] text-ink-faint">
                      <Snippet text={item.snippet} />
                    </span>
                  ) : null}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-rule px-4 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
          <span>↑↓ move</span>
          <span>enter open</span>
          <span>esc close</span>
          {searching ? <span className="ml-auto">searching</span> : null}
        </div>
      </div>
    </div>
  );
}
