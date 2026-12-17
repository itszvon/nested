"use client";

import { useEffect } from "react";
import { applyTheme } from "@/lib/theme-client";

/**
 * Pins the signed-in theme to <html>, so loading states, route transitions and
 * anything outside the page wrapper (body background, scrollbars) use it too.
 * Renders nothing.
 */
export function ThemeSync({ theme }: { theme: string }) {
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return null;
}
