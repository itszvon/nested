"use client";

import { useEffect, useState } from "react";

const KEY = "nested.focus";

/**
 * Focus mode: hides the sidebar and everything in the header except this
 * control, leaving the editor full width. Remembered per device.
 */
export function FocusToggle() {
  const [focus, setFocus] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(KEY) === "1";
    // Hydration-safe read of a device preference; there is no external store.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFocus(stored);
    document.documentElement.dataset.focus = stored ? "1" : "";
  }, []);

  function toggle() {
    const next = !focus;
    setFocus(next);
    document.documentElement.dataset.focus = next ? "1" : "";
    try {
      localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      /* storage disabled; the mode still works for this session */
    }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "f"
      ) {
        event.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={focus}
      title="Focus mode (Ctrl+Shift+F)"
      className="h-7 border border-rule px-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint hover:border-rule-strong hover:text-ink"
    >
      {focus ? "exit focus" : "focus"}
    </button>
  );
}
