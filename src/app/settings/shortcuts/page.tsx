import type { Metadata } from "next";
import Link from "next/link";
import { SHORTCUT_GROUPS } from "@/lib/shortcuts";

export const metadata: Metadata = {
  title: "Cmd shortcuts · Nested",
  robots: { index: false, follow: false },
};

export default function ShortcutsPage() {
  return (
    <div className="min-h-dvh bg-ground text-ink">
      <header className="flex h-12 items-center gap-4 border-b border-rule px-4">
        <Link
          href="/app"
          className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint hover:text-ink"
        >
          ← back to files
        </Link>
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink">
          cmd shortcuts
        </span>
        <Link
          href="/settings"
          className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint hover:text-ink"
        >
          settings
        </Link>
      </header>

      <div className="mx-auto max-w-4xl px-6 py-10">
        <p className="text-[13px] leading-relaxed text-ink-dim">
          Every binding in the app. Modifiers are written for Windows/Linux; on a Mac, use Cmd
          wherever Ctrl appears.
        </p>

        <div className="mt-8 space-y-10">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title}>
              <h2 className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                {group.title}
              </h2>
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule">
                    <th className="w-[220px] py-2 pr-4 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                      keys
                    </th>
                    <th className="py-2 pr-4 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                      command
                    </th>
                    <th className="w-[190px] py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                      where
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {group.items.map((item) => (
                    <tr key={`${item.keys}:${item.command}`} className="border-b border-rule">
                      <td className="py-2 pr-4 align-top">
                        <kbd className="border border-rule px-1.5 py-0.5 font-mono text-[11px] text-ink">
                          {item.keys}
                        </kbd>
                      </td>
                      <td className="py-2 pr-4 align-top text-[13px] text-ink-dim">
                        {item.command}
                      </td>
                      <td className="py-2 align-top text-[11px] text-ink-faint">{item.context}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
