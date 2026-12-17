"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { appUrl } from "@/lib/app-url";
import type { FileRow } from "@/lib/tree";

const KEY = "nested.openTabs";
const CLOSED_KEY = "nested.closedTabs";
const PINNED_KEY = "nested.pinnedTabs";
const MAX = 20;

type DirtyEvent = CustomEvent<{ id: string; dirty: boolean }>;

/**
 * Open files, in the order they were opened. The URL stays authoritative
 * (/app/<id> primary, ?s= split), so a reload restores exactly what was on screen.
 *
 * A tab click opens in the primary pane; clicking the tab that is already in
 * the split pane swaps the two. The split control on a non-active tab puts that
 * file in the second pane.
 */
export function FileTabs({
  files,
  activeId,
  splitId,
}: {
  files: FileRow[];
  activeId: string | null;
  splitId: string | null;
}) {
  const router = useRouter();

  const [tabs, setTabs] = useState<string[]>([]);
  const [closed, setClosed] = useState<string[]>([]);
  const [pinned, setPinned] = useState<string[]>([]);
  const closedRef = useRef<string[]>([]);

  useEffect(() => {
    closedRef.current = closed;
  }, [closed]);
  const [hydrated, setHydrated] = useState(false);
  const [dirty, setDirty] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // Hydration-safe read of local UI state; there is no external store.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setTabs((JSON.parse(raw) as string[]).slice(-MAX));
      const recent = localStorage.getItem(CLOSED_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (recent) setClosed((JSON.parse(recent) as string[]).slice(-20));
      const pins = localStorage.getItem(PINNED_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (pins) setPinned(JSON.parse(pins) as string[]);
    } catch {
      /* corrupt storage is not worth failing over */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(tabs));
      localStorage.setItem(CLOSED_KEY, JSON.stringify(closed));
      localStorage.setItem(PINNED_KEY, JSON.stringify(pinned));
    } catch {
      /* ignore quota errors */
    }
  }, [tabs, closed, pinned, hydrated]);

  function togglePin(id: string) {
    setPinned((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }

  // Opening a file by any route (tree, palette, a link) adds it to the strip.
  useEffect(() => {
    if (!activeId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTabs((current) =>
      current.includes(activeId) ? current : [...current, activeId].slice(-MAX),
    );
  }, [activeId]);

  // The pane reports its own unsaved state; the strip only draws the dot.
  useEffect(() => {
    function onDirty(event: Event) {
      const { id, dirty: isDirty } = (event as DirtyEvent).detail;
      setDirty((current) => {
        const next = new Set(current);
        if (isDirty) next.add(id);
        else next.delete(id);
        return next;
      });
    }
    window.addEventListener("nested:dirty", onDirty);
    return () => window.removeEventListener("nested:dirty", onDirty);
  }, []);

  function navigate(nextActive: string | null, nextSplit: string | null) {
    // Leaving the editor blurs it before the pane is replaced. Chrome can keep
    // a half-finished input/composition state tied to the document, which is
    // what makes the next file show a caret that ignores typed characters.
    const active = document.activeElement as HTMLElement | null;
    if (active?.closest(".cm-editor")) active.blur();
    router.replace(appUrl({ file: nextActive, split: nextSplit }), { scroll: false });
  }

  /**
   * The new pane streams in, so ask once now (an already-open file focuses
   * synchronously) and once after the route settles (a new pane mounts).
   */
  function requestEditorFocus(id: string) {
    const send = () =>
      window.dispatchEvent(new CustomEvent("nested:focus-editor", { detail: id }));
    send();
    window.setTimeout(send, 250);
  }

  function open(id: string) {
    if (id === splitId && activeId) {
      navigate(id, activeId);
      requestEditorFocus(id);
      return;
    }
    navigate(id, splitId && splitId !== id ? splitId : null);
    requestEditorFocus(id);
  }

  function close(id: string) {
    const index = tabs.indexOf(id);
    const nextTabs = tabs.filter((tab) => tab !== id);
    setTabs(nextTabs);

    let nextActive = activeId;
    let nextSplit = splitId;

    if (id === activeId) {
      nextActive = nextTabs[Math.min(index, nextTabs.length - 1)] ?? null;
    }
    if (id === splitId) nextSplit = null;
    if (nextSplit === nextActive) nextSplit = null;

    setClosed((stack) => [...stack, id].slice(-20));
    setPinned((current) => current.filter((entry) => entry !== id));

    setDirty((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });

    navigate(nextActive, nextSplit);
    if (nextActive) requestEditorFocus(nextActive);
  }

  function reopenLast() {
    const id = closedRef.current[closedRef.current.length - 1];
    if (!id) return;

    setClosed((stack) => stack.slice(0, -1));
    setTabs((current) => (current.includes(id) ? current : [...current, id].slice(-MAX)));
    navigate(id, splitId);
    requestEditorFocus(id);
  }

  // Ctrl/Cmd+Shift+T reopens the last closed tab, in this app rather than the
  // browser's tab history.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "t"
      ) {
        event.preventDefault();
        reopenLast();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitId]);

  function toggleSplit(id: string) {
    if (id === activeId) return;
    navigate(activeId, splitId === id ? null : id);
  }

  if (tabs.length === 0) return null;

  const nameOf = (id: string) => files.find((file) => file.id === id)?.name ?? "missing file";

  return (
    <div
      role="tablist"
      aria-label="Open files"
      className="flex h-8 shrink-0 items-stretch overflow-x-auto border-b border-rule bg-ground/40"
    >
      {[...tabs]
        .sort((a, b) => Number(pinned.includes(b)) - Number(pinned.includes(a)))
        .map((id) => {
        const active = id === activeId;
        const split = id === splitId;
        const isPinned = pinned.includes(id);

        return (
          <div
            key={id}
            className={[
              "group flex min-w-0 max-w-[220px] items-center gap-1.5 border-r border-rule pl-3 pr-1",
              active ? "bg-panel text-ink shadow-[inset_0_2px_0_var(--color-accent)]" : "",
              split && !active ? "text-[var(--color-accent-text)]" : "text-ink-dim",
            ].join(" ")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => open(id)}
              title={active ? `${nameOf(id)} (primary pane)` : `${nameOf(id)} — click to swap in`}
              className="flex min-w-0 items-center gap-1.5 py-1 text-[11px] hover:text-ink"
            >
              {dirty.has(id) ? (
                <span aria-label="unsaved changes" className="h-1.5 w-1.5 shrink-0 bg-accent" />
              ) : null}
              {split && !active ? (
                <span aria-label="in split view" className="shrink-0 font-mono text-[9px]">
                  ◫
                </span>
              ) : null}
              <span className="truncate">{nameOf(id)}</span>
            </button>

            <button
              type="button"
              onClick={() => togglePin(id)}
              aria-pressed={isPinned}
              title={isPinned ? `Unpin ${nameOf(id)}` : `Pin ${nameOf(id)} first`}
              className={[
                "shrink-0 px-1 font-mono text-[9px] uppercase tracking-[0.08em] hover:text-ink",
                isPinned ? "text-[var(--color-accent-text)]" : "text-ink-faint opacity-0 group-hover:opacity-100",
              ].join(" ")}
            >
              pin
            </button>

            {!active ? (
              <button
                type="button"
                onClick={() => toggleSplit(id)}
                title={split ? "Close split view" : "Open in split view"}
                aria-label={split ? "Close split view" : `Open ${nameOf(id)} in split view`}
                className="shrink-0 px-1 font-mono text-[10px] text-ink-faint hover:text-ink"
              >
                ◫
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => close(id)}
              title={`Close ${nameOf(id)}`}
              aria-label={`Close ${nameOf(id)}`}
              className="shrink-0 px-1 font-mono text-[11px] text-ink-faint opacity-0 hover:text-ink group-hover:opacity-100"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
