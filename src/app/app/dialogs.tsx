"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createFile,
  createFolder,
  deleteVersion,
  deleteForever,
  emptyTrash,
  getTrashFile,
  getVersionContent,
  listSnapshots,
  listTrash,
  listVersions,
  readNotes,
  restoreFromTrash,
  saveFile,
  saveNotes,
  type TrashItem,
  restoreProjectSnapshot,
  restoreVersion,
  type FileKind,
  type SnapshotSummary,
  type VersionSummary,
} from "./actions";
import { buildDiffRows, type DiffRow } from "@/lib/diff";
import { describeImport } from "@/lib/import";

const LANGUAGES = [
  { id: "python", label: "Python", ext: "py", status: "runs" },
  { id: "javascript", label: "JavaScript", ext: "js", status: "runs" },
  { id: "htmlcss", label: "HTML/CSS", ext: "html", status: "preview" },
  { id: "typescript", label: "TypeScript", ext: "ts", status: "runs" },
  { id: "java", label: "Java", ext: "java", status: "remote" },
  { id: "go", label: "Go", ext: "go", status: "remote" },
  { id: "rust", label: "Rust", ext: "rs", status: "remote" },
  { id: "cpp", label: "C++", ext: "cpp", status: "remote" },
  { id: "sql", label: "SQL", ext: "sql", status: "runs" },
  { id: "bash", label: "Bash", ext: "sh", status: "remote" },
  { id: "json", label: "JSON", ext: "json", status: "checks" },
  { id: "yaml", label: "YAML", ext: "yaml", status: "checks" },
] as const;

const EXT_LANGUAGE: Record<string, string> = {
  py: "python",
  java: "java",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  html: "html",
  htm: "html",
  css: "css",
  cpp: "cpp",
  cxx: "cpp",
  cc: "cpp",
  h: "cpp",
  hpp: "cpp",
  go: "go",
  rs: "rust",
  sql: "sql",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  json: "json",
  yaml: "yaml",
  yml: "yaml",
};

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // onClose is almost always an inline arrow, so keeping it in a ref lets the
  // focus trap install once. With it in the dependency list every parent
  // render tore the trap down and called previous.focus(), which pulled the
  // caret out from under whatever the user was typing into.
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    const focusable = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );

    // Focus moves into the dialog on open and returns to the control that
    // opened it on close, so keyboard users never lose their place.
    (focusable()[0] ?? panel)?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const items = focusable();
      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-[18vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="w-[380px] border border-rule-strong bg-panel"
      >
        <div className="border-b border-rule px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-dim">
          {title}
        </div>
        {children}
      </div>
    </div>
  );
}

const fieldClass =
  "h-8 w-full border border-rule bg-ground px-2 text-[13px] text-ink outline-none focus:border-accent";

/** Creates a Markdown or code file. The type is never implicit. */
export function NewFileDialog({
  folderId,
  folderName,
  onClose,
  onCreated,
}: {
  folderId: string | null;
  folderName: string;
  onClose: () => void;
  onCreated: (fileId: string) => void;
}) {
  const [kind, setKind] = useState<FileKind>("markdown");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]["id"]>("python");
  const [ext, setExt] = useState("md");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedLanguage = LANGUAGES.find((entry) => entry.id === language) ?? LANGUAGES[0];

  useEffect(() => inputRef.current?.focus(), []);

  function chooseKind(next: FileKind) {
    setKind(next);
    setExt(next === "markdown" ? "md" : LANGUAGES.find((l) => l.id === language)?.ext ?? "py");
  }

  function chooseLanguage(id: (typeof LANGUAGES)[number]["id"]) {
    setLanguage(id);
    setExt(LANGUAGES.find((l) => l.id === id)?.ext ?? "py");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    const base = name.trim();
    if (!base) {
      setError("Give it a name.");
      return;
    }

    const cleanExt = ext.trim().replace(/^\./, "");
    if (kind === "code" && !cleanExt) {
      setError("Give it an extension.");
      return;
    }

    const fullName = cleanExt ? `${base}.${cleanExt}` : base;

    setBusy(true);
    setError(null);

    const result = await createFile({
      folderId,
      name: fullName,
      kind,
      language: kind === "code" ? EXT_LANGUAGE[cleanExt.toLowerCase()] ?? language : null,
    });

    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.id) onCreated(result.id);
  }

  return (
    <Modal title={`New file · ${folderName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 p-4">
        <div className="flex gap-2">
          {(["markdown", "code"] as FileKind[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => chooseKind(option)}
              aria-pressed={kind === option}
              className={[
                "h-8 flex-1 border font-mono text-[10px] uppercase tracking-[0.12em]",
                kind === option
                  ? "border-accent bg-accent/15 text-ink"
                  : "border-rule text-ink-dim hover:border-rule-strong",
              ].join(" ")}
            >
              {option === "markdown" ? "Text file" : "Code file"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="name"
            aria-label="File name"
            className={fieldClass}
          />
          <span className="font-mono text-[11px] text-ink-faint">.</span>
          <input
            value={ext}
            onChange={(event) => setExt(event.target.value)}
            aria-label="Extension"
            className="h-8 w-16 border border-rule bg-ground px-2 text-[13px] text-ink outline-none focus:border-accent"
          />
        </div>

        {kind === "code" ? (
          <div className="space-y-1.5">
            <select
              value={language}
              onChange={(event) => chooseLanguage(event.target.value as typeof language)}
              aria-label="Language"
              className={fieldClass}
            >
              {LANGUAGES.map((entry) => (
                <option key={entry.id} value={entry.id} className="bg-panel">
                  {entry.label}
                  {entry.status === "remote"
                    ? "  ·  runs remotely"
                    : entry.status === "preview"
                      ? "  ·  preview only"
                      : entry.status === "checks"
                        ? "  ·  checked here"
                        : "  ·  runs here"}
                </option>
              ))}
            </select>

            <p className="text-[11px] leading-relaxed text-ink-faint">
              {selectedLanguage.status === "runs"
                ? "Runs inside Nested."
                : selectedLanguage.status === "remote"
                  ? "Runs in a sandboxed remote judge. Press Run to send this file there."
                  : selectedLanguage.status === "preview"
                    ? "HTML and CSS render as a preview. Nothing executes."
                    : "Parsed and checked in the browser. Run prints the parsed result."}
            </p>
          </div>
        ) : (
          <p className="text-[11px] leading-relaxed text-ink-faint">
            Plain text. No highlighting, no formatting, no preview.
          </p>
        )}

        {error ? <p className="text-[11px] text-red-300">{error}</p> : null}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-8 border border-accent bg-accent px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white disabled:opacity-50"
          >
            {busy ? "Creating" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function NewFolderDialog({
  parentId,
  parentName,
  onClose,
  onCreated,
}: {
  parentId: string | null;
  parentName: string;
  onClose: () => void;
  onCreated: (folderId: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError("Give it a name.");
      return;
    }

    setBusy(true);
    setError(null);
    const result = await createFolder(parentId, name);
    setBusy(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.id) onCreated(result.id);
  }

  return (
    <Modal title={`New folder · ${parentName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 p-4">
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="folder name"
          aria-label="Folder name"
          className={fieldClass}
        />
        {error ? <p className="text-[11px] text-red-300">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-8 border border-accent bg-accent px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white disabled:opacity-50"
          >
            {busy ? "Creating" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function SaveProjectDialog({
  fileCount,
  onClose,
  onSave,
}: {
  fileCount: number;
  onClose: () => void;
  onSave: (message: string) => Promise<void>;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(message.trim());
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Save project" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 p-4">
        <p className="text-[12px] leading-relaxed text-ink-dim">
          {fileCount} changed file{fileCount === 1 ? "" : "s"} will be saved together as one
          snapshot.
        </p>
        <input
          autoFocus
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="message (optional)"
          aria-label="Snapshot message"
          className={fieldClass}
        />
        {error ? <p className="text-[11px] text-red-300">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-8 border border-accent bg-accent px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white disabled:opacity-50"
          >
            {busy ? "Saving" : "Save project"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ProjectHistoryDialog({
  projectId,
  projectName,
  onClose,
  onRestored,
}: {
  projectId: string;
  projectName: string;
  onClose: () => void;
  onRestored: () => void;
}) {
  const [snapshots, setSnapshots] = useState<SnapshotSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await listSnapshots(projectId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSnapshots(result.snapshots);
  }, [projectId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const result = await listSnapshots(projectId);
      if (!alive) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSnapshots(result.snapshots);
    })();
    return () => {
      alive = false;
    };
  }, [projectId]);

  async function restore(id: string) {
    setBusy(true);
    const result = await restoreProjectSnapshot(id);
    setBusy(false);
    setConfirming(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNote(`Restored ${result.changed} file${result.changed === 1 ? "" : "s"}.`);
    onRestored();
    await load();
  }

  return (
    <Modal title={`Project history · ${projectName}`} onClose={onClose}>
      {error ? (
        <p className="border-b border-rule bg-accent/10 px-4 py-2 text-[11px] text-ink">{error}</p>
      ) : null}
      {note ? (
        <p className="border-b border-rule px-4 py-2 text-[11px] text-ink-dim">{note}</p>
      ) : null}

      <div className="max-h-[46vh] overflow-y-auto">
        {snapshots !== null && snapshots.length === 0 ? (
          <p className="px-4 py-6 text-[12px] leading-relaxed text-ink-faint">
            No project snapshots yet. Save Project creates one and captures every changed file
            at once.
          </p>
        ) : null}

        {snapshots?.map((snapshot) => {
          const when = stampDate(snapshot.created_at);
          const asking = confirming === snapshot.id;

          return (
            <div
              key={snapshot.id}
              className="flex items-center gap-3 border-b border-rule px-4 py-2 text-[11px]"
            >
              <span className="w-[86px] shrink-0 font-mono text-[10px] text-ink-faint">
                {when.day}
              </span>
              <span className="w-[64px] shrink-0 font-mono text-[10px] text-ink-dim">
                {when.time}
              </span>
              <span className="w-[92px] shrink-0 font-mono text-[10px] text-ink-faint">
                {snapshot.file_count} file{snapshot.file_count === 1 ? "" : "s"}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-ink-dim">
                {snapshot.message ?? ""}
              </span>

              {asking ? (
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void restore(snapshot.id)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-text)]"
                  >
                    restore all
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint"
                  >
                    no
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(snapshot.id)}
                  className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:text-ink"
                >
                  restore
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between px-4 py-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
          restoring writes every changed file
        </span>
        <button
          type="button"
          onClick={onClose}
          className="h-7 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
        >
          Close
        </button>
      </div>
    </Modal>
  );
}

export function TrashDialog({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<{ name: string; content: string } | null>(null);

  function keyOf(item: TrashItem) {
    return `${item.kind}:${item.id}`;
  }

  function toggleSelected(item: TrashItem) {
    setSelected((current) => {
      const next = new Set(current);
      const key = keyOf(item);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function restoreSelected() {
    const picks = (items ?? []).filter((item) => selected.has(keyOf(item)));
    let failed = 0;

    for (const item of picks) {
      const result = await restoreFromTrash(item.kind, item.id);
      if (!result.ok) failed += 1;
    }

    setSelected(new Set());
    setSelectMode(false);
    if (failed > 0) setError(`${failed} item${failed === 1 ? "" : "s"} could not be restored.`);
    onChanged();
    await load();
  }

  async function previewItem(item: TrashItem) {
    setBusyId(item.id);
    const result = await getTrashFile(item.id);
    setBusyId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPreview({ name: result.name, content: result.content });
  }

  const load = useCallback(async () => {
    const result = await listTrash();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setItems(result.items);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function restore(item: TrashItem) {
    setBusyId(item.id);
    const result = await restoreFromTrash(item.kind, item.id);
    setBusyId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChanged();
    await load();
  }

  async function purge(item: TrashItem) {
    setBusyId(item.id);
    const result = await deleteForever(item.kind, item.id);
    setBusyId(null);
    setConfirmId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChanged();
    await load();
  }

  async function purgeAll() {
    setConfirmEmpty(false);
    const result = await emptyTrash();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChanged();
    await load();
  }

  return (
    <Modal title="Trash" onClose={onClose}>
      {error ? (
        <p className="border-b border-rule bg-accent/10 px-4 py-2 text-[11px] text-ink">{error}</p>
      ) : null}

      <div className="flex h-8 items-center gap-3 border-b border-rule px-4">
        <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
          <input
            type="checkbox"
            checked={selectMode}
            onChange={(event) => {
              setSelectMode(event.target.checked);
              if (!event.target.checked) setSelected(new Set());
            }}
            className="h-3 w-3 accent-[var(--color-accent)]"
          />
          select
        </label>

        {selectMode && selected.size > 0 ? (
          <>
            <span className="font-mono text-[10px] text-ink-dim">{selected.size} selected</span>
            <button
              type="button"
              onClick={() => void restoreSelected()}
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:text-ink"
            >
              restore
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="ml-auto font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-ink"
            >
              clear
            </button>
          </>
        ) : null}
      </div>

      <div className="max-h-[46vh] overflow-y-auto">
        {items !== null && items.length === 0 ? (
          <p className="px-4 py-6 text-[12px] leading-relaxed text-ink-faint">
            Trash is empty. Deleted files and folders wait here for thirty days.
          </p>
        ) : null}

        {items?.map((item) => {
          const purging = confirmId === item.id;
          return (
            <div
              key={item.id}
              className="flex items-center gap-3 border-b border-rule px-4 py-2 text-[11px]"
            >
              {selectMode ? (
                <input
                  type="checkbox"
                  checked={selected.has(keyOf(item))}
                  onChange={() => toggleSelected(item)}
                  aria-label={`Select ${item.name}`}
                  className="h-3 w-3 shrink-0 accent-[var(--color-accent)]"
                />
              ) : null}

              <span className="w-[34px] shrink-0 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                {item.kind}
              </span>
              <span className="min-w-0 flex-1 truncate text-[12px] text-ink-dim">{item.name}</span>
              <span className="shrink-0 font-mono text-[10px] text-ink-faint">
                {item.days_left}d left
              </span>

              {purging ? (
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void purge(item)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-text)]"
                  >
                    delete forever
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId(null)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint"
                  >
                    no
                  </button>
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-2">
                  {item.kind === "file" ? (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void previewItem(item)}
                      className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-ink disabled:opacity-40"
                    >
                      view
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void restore(item)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:text-ink disabled:opacity-40"
                  >
                    restore
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => setConfirmId(item.id)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-[var(--color-accent-text)] disabled:opacity-40"
                  >
                    delete
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      {preview ? (
        <div className="border-t border-rule">
          <div className="flex items-center gap-3 px-4 py-2">
            <span className="min-w-0 truncate font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
              preview · {preview.name}
            </span>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="ml-auto font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-ink"
            >
              close
            </button>
          </div>
          <pre className="max-h-52 overflow-auto px-4 pb-3 font-mono text-[11px] leading-[1.6] text-ink-dim">
            {preview.content}
          </pre>
        </div>
      ) : null}

      <div className="flex items-center gap-3 px-4 py-2">
        {confirmEmpty ? (
          <>
            <span className="text-[11px] text-ink-dim">Delete everything in the trash?</span>
            <button
              type="button"
              onClick={() => void purgeAll()}
              className="ml-auto font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-text)]"
            >
              yes, empty
            </button>
            <button
              type="button"
              onClick={() => setConfirmEmpty(false)}
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint"
            >
              no
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={!items || items.length === 0}
              onClick={() => setConfirmEmpty(true)}
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-[var(--color-accent-text)] disabled:opacity-40"
            >
              empty trash
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-auto h-7 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
            >
              Close
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

const SOURCE_LABEL: Record<VersionSummary["source"], string> = {
  file: "save",
  project: "project",
  auto: "auto",
};

function stampDate(iso: string) {
  const date = new Date(iso);
  return {
    day: date.toLocaleDateString([], { year: "numeric", month: "short", day: "2-digit" }),
    time: date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  };
}

/**
 * The per-file history. Restoring puts the content into the buffer, it does not
 * write the file, so the user still decides when to save.
 */
export function VersionHistoryDialog({
  fileId,
  fileName,
  currentContent,
  onClose,
  onRestore,
}: {
  fileId: string;
  fileName: string;
  /** The saved text, for diffing a version against what is live now. */
  currentContent: string;
  onClose: () => void;
  onRestore: (content: string) => void;
}) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [hideAuto, setHideAuto] = useState(false);
  const [diff, setDiff] = useState<{
    rows: DiffRow[];
    at: string;
    truncated: boolean;
  } | null>(null);
  const [diffBusy, setDiffBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await listVersions(fileId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setVersions(result.versions);
  }, [fileId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const result = await listVersions(fileId);
      if (!alive) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setVersions(result.versions);
    })();
    return () => {
      alive = false;
    };
  }, [fileId]);

  async function restore(id: string) {
    setBusyId(id);
    const result = await restoreVersion(id);
    setBusyId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onRestore(result.content);
    await load();
  }

  async function showDiff(version: VersionSummary) {
    setDiffBusy(version.id);
    const result = await getVersionContent(version.id);
    setDiffBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // Left is the old version, right is the file as saved now.
    const built = buildDiffRows(result.content, currentContent);
    setDiff({ rows: built.rows, at: result.at, truncated: built.truncated });
  }

  async function remove(id: string) {
    setBusyId(id);
    const result = await deleteVersion(id);
    setBusyId(null);
    setConfirmDelete(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await load();
  }

  const visible = (versions ?? []).filter((version) => !hideAuto || version.source !== "auto");

  if (diff) {
    const added = diff.rows.filter((row) => row.kind === "add").length;
    const removed = diff.rows.filter((row) => row.kind === "del").length;
    const changed = diff.rows.filter((row) => row.kind === "change").length;

    return (
      <Modal title={`Diff · ${fileName}`} onClose={() => setDiff(null)}>
        <div className="flex items-center gap-3 border-b border-rule px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
          <span>{new Date(diff.at).toLocaleString()}</span>
          <span>→ saved now</span>
          <span className="ml-auto">
            +{added} −{removed}
            {changed > 0 ? ` ~${changed}` : ""}
          </span>
        </div>

        <div className="max-h-[56vh] overflow-auto bg-ground/40 font-mono text-[11px] leading-[1.6]">
          <table className="w-full border-collapse">
            <tbody>
              {diff.rows.map((row, index) => (
                <tr key={index}>
                  <td className="w-10 select-none border-r border-rule px-2 text-right text-[10px] text-ink-faint">
                    {row.leftNo ?? ""}
                  </td>
                  <td
                    className={[
                      "whitespace-pre px-3 text-ink-dim",
                      row.kind === "del" || row.kind === "change"
                        ? "bg-[var(--color-diff-del)]"
                        : "",
                    ].join(" ")}
                  >
                    {row.left ?? ""}
                  </td>
                  <td className="w-10 select-none border-l border-r border-rule px-2 text-right text-[10px] text-ink-faint">
                    {row.rightNo ?? ""}
                  </td>
                  <td
                    className={[
                      "whitespace-pre px-3 text-ink-dim",
                      row.kind === "add" || row.kind === "change"
                        ? "bg-[var(--color-diff-add)]"
                        : "",
                    ].join(" ")}
                  >
                    {row.right ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {diff.truncated ? (
          <p className="border-t border-rule px-4 py-2 text-[11px] text-ink-faint">
            Diff truncated; only the first rows are shown.
          </p>
        ) : null}

        <div className="flex justify-end gap-2 px-4 py-2">
          <button
            type="button"
            onClick={() => setDiff(null)}
            className="h-7 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
          >
            Back to versions
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Version history · ${fileName}`} onClose={onClose}>
      <div className="flex items-center gap-3 border-b border-rule px-4 py-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
          {versions === null ? "loading" : `${visible.length} version${visible.length === 1 ? "" : "s"}`}
        </span>
        <button
          type="button"
          onClick={() => setHideAuto((value) => !value)}
          aria-pressed={hideAuto}
          className="ml-auto font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-ink"
        >
          {hideAuto ? "show auto" : "hide auto"}
        </button>
      </div>

      {error ? (
        <p className="border-b border-rule bg-accent/10 px-4 py-2 text-[11px] text-ink">{error}</p>
      ) : null}

      <div className="max-h-[46vh] overflow-y-auto">
        {versions !== null && visible.length === 0 ? (
          <p className="px-4 py-6 text-[12px] leading-relaxed text-ink-faint">
            No saved versions yet. Press Save File to create one.
          </p>
        ) : null}

        {visible.map((version) => {
          const when = stampDate(version.created_at);
          const confirming = confirmDelete === version.id;

          return (
            <div
              key={version.id}
              className="flex items-center gap-3 border-b border-rule px-4 py-2 text-[11px]"
            >
              <span className="w-[86px] shrink-0 font-mono text-[10px] text-ink-faint">
                {when.day}
              </span>
              <span className="w-[64px] shrink-0 font-mono text-[10px] text-ink-dim">
                {when.time}
              </span>
              <span className="w-[54px] shrink-0 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                {SOURCE_LABEL[version.source]}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-ink-dim">
                {version.label ?? ""}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-ink-faint">
                {version.byte_size} B
              </span>

              {confirming ? (
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void remove(version.id)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-text)]"
                  >
                    delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint"
                  >
                    no
                  </button>
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={diffBusy === version.id}
                    onClick={() => void showDiff(version)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-ink disabled:opacity-40"
                  >
                    diff
                  </button>
                  <button
                    type="button"
                    disabled={busyId === version.id}
                    onClick={() => void restore(version.id)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:text-ink disabled:opacity-40"
                  >
                    restore
                  </button>
                  <button
                    type="button"
                    disabled={busyId === version.id}
                    onClick={() => setConfirmDelete(version.id)}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint hover:text-[var(--color-accent-text)] disabled:opacity-40"
                  >
                    delete
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-end px-4 py-2">
        <button
          type="button"
          onClick={onClose}
          className="h-7 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
        >
          Close
        </button>
      </div>
    </Modal>
  );
}

export function NotesDialog({
  kind,
  id,
  name,
  onClose,
}: {
  kind: "folder" | "file";
  id: string;
  name: string;
  onClose: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await readNotes(kind, id);
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        setText("");
        return;
      }
      setText(result.notes);
    })();
    return () => {
      cancelled = true;
    };
  }, [kind, id]);

  async function save() {
    if (text === null) return;
    setSaving(true);
    setError(null);
    const result = await saveNotes(kind, id, text);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
  }

  return (
    <Modal title={`Notes · ${name}`} onClose={onClose}>
      <div className="space-y-3 p-4">
        <textarea
          value={text ?? ""}
          onChange={(event) => setText(event.target.value)}
          placeholder="Plain text. Nothing is rendered."
          aria-label="Notes"
          spellCheck={false}
          rows={12}
          className="w-full resize-y border border-rule bg-ground px-3 py-2 font-mono text-[12px] leading-relaxed text-ink outline-none placeholder:text-ink-faint focus:border-accent"
        />
        {error ? <p className="text-[11px] text-red-300">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim hover:border-rule-strong hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || text === null}
            className="h-8 border border-accent bg-accent px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white disabled:opacity-40"
          >
            {saving ? "Saving" : "Save notes"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onClose,
  onConfirm,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
  /** Optional second outcome, shown between Cancel and confirm. */
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-4 p-4">
        <p className="text-[13px] leading-relaxed text-ink-dim">{body}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
          >
            Cancel
          </button>
          {secondaryLabel && onSecondary ? (
            <button
              type="button"
              onClick={onSecondary}
              className="h-8 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-rule-strong"
            >
              {secondaryLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onConfirm}
            className="h-8 border border-accent px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-accent-text)]"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Upload one or more text files. Language comes from the extension; unknown
 * types join the Markdown family, and `.txt` is renamed to `.md` because that
 * is how the editor stores plain text.
 */
export function ImportFileDialog({
  folderId,
  folderName,
  onClose,
  onImported,
}: {
  folderId: string | null;
  folderName: string;
  onClose: () => void;
  onImported: (count: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const list = Array.from(event.target.files ?? []);
    if (list.length === 0) return;

    setBusy(true);
    setError(null);
    let imported = 0;

    for (const upload of list) {
      let text = "";
      try {
        text = await upload.text();
      } catch {
        setError(`${upload.name}: could not be read.`);
        continue;
      }

      const shape = describeImport(upload.name);
      const created = await createFile({
        folderId,
        name: shape.name,
        kind: shape.kind,
        language: shape.language,
      });

      if (!created.ok) {
        setError(`${upload.name}: ${created.error}`);
        continue;
      }

      if (created.id) {
        const saved = await saveFile(created.id, text, 1);
        if (!saved.ok) {
          setError(`${upload.name}: ${saved.error}`);
          continue;
        }
      }

      imported += 1;
    }

    setBusy(false);
    setDone(imported);
    if (imported > 0) onImported(imported);
  }

  return (
    <Modal title={`Import into ${folderName}`} onClose={onClose}>
      <div className="space-y-4 p-4">
        <p className="text-[12px] leading-relaxed text-ink-dim">
          Pick text files. The extension decides the language: <code>.py</code>, <code>.js</code>,{" "}
          <code>.ts</code>, <code>.go</code>, <code>.rs</code>, <code>.sql</code>,{" "}
          <code>.sh</code>, <code>.html</code>, <code>.css</code>, <code>.cpp</code>,{" "}
          <code>.json</code> and <code>.yaml</code> become code files. Everything else —
          including <code>.txt</code> — becomes Markdown.
        </p>

        <input
          type="file"
          multiple
          onChange={(event) => void handleFiles(event)}
          disabled={busy}
          className="block w-full border border-rule bg-ground px-3 py-2 text-[12px] text-ink-dim file:mr-3 file:border-0 file:bg-transparent file:font-mono file:text-[10px] file:uppercase file:tracking-[0.1em] file:text-ink"
        />

        {busy ? <p className="text-[11px] text-ink-faint">Importing…</p> : null}
        {done !== null && !busy ? (
          <p className="text-[11px] text-ink-dim">
            Imported {done} file{done === 1 ? "" : "s"}.
          </p>
        ) : null}
        {error ? <p className="text-[11px] text-red-300">{error}</p> : null}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 border border-rule px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
