import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getFile } from "@/lib/files";
import { getCurrentUser } from "@/lib/supabase/server";
import { fontStack, readSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceRows } from "@/lib/workspace";
import { appUrl, isFileId } from "@/lib/app-url";
import { ThemeSync } from "@/app/theme-sync";
import { FocusToggle } from "../focus-toggle";
import { signOut } from "../actions";
import { CommandPalette } from "../command-palette";
import { FileTabs } from "../tabs";
import { FileDiff } from "../diff-view";
import { FilePane } from "../file-pane";
import { SidebarShell } from "../sidebar-shell";
import { SidebarToggle } from "../sidebar-toggle";
import { WorkspaceTree } from "../tree";

export const metadata: Metadata = {
  title: "Nested",
  robots: { index: false, follow: false },
};

// The shell needs the session and the tree before it can render anything.
export const instant = false;

export default async function AppPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<{
    f?: string;
    versions?: string;
    r?: string;
    s?: string;
    diff?: string;
    line?: string;
  }>;
}) {
  await connection();

  if (!isSupabaseConfigured()) redirect("/login");

  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();

  const [{ folders, files }, route, query, profile] = await Promise.all([
    getWorkspaceRows(),
    params,
    searchParams,
    supabase
      .from("profiles")
      .select("display_name, avatar, settings, is_admin")
      .maybeSingle(),
  ]);

  const settings = readSettings(profile.data?.settings);

  const folderMap = new Map(folders.map((folder) => [folder.id, folder]));

  /** Root-to-parent folder ancestry for a file. The file itself is rendered by
   * the pane, so it is not included here. */
  function ancestry(folderId: string | null): Array<{ id: string; name: string }> {
    const parts: Array<{ id: string; name: string }> = [];
    let current = folderId;

    while (current) {
      const folder = folderMap.get(current);
      if (!folder) break;
      parts.unshift({ id: folder.id, name: folder.name });
      current = folder.parent_id;
    }

    return parts;
  }

  // Old links used /app?f=<id>. Send them to the canonical path once, keeping
  // the state around them.
  if (query.f && !route.slug?.length) {
    redirect(
      appUrl({
        file: query.f,
        split: query.s,
        versions: query.versions === "1",
        diff: query.diff === "1",
        line: query.line,
        reload: query.r,
      }),
    );
  }

  const primary = route.slug?.[0];
  if ((primary && !isFileId(primary)) || (route.slug?.length ?? 0) > 1) notFound();

  const selectedId = primary ?? null;
  const splitId =
    query.s && isFileId(query.s) && query.s !== selectedId ? query.s : null;
  const diffMode = query.diff === "1";
  const [openFile, splitFile] = await Promise.all([
    selectedId ? getFile(selectedId) : Promise.resolve(null),
    splitId ? getFile(splitId) : Promise.resolve(null),
  ]);

  return (
    <div
      data-theme={settings.theme}
      style={{ "--editor-font": fontStack(settings.fontFamily) } as React.CSSProperties}
      className="flex h-dvh flex-col bg-ground text-ink"
    >
      <ThemeSync theme={settings.theme} />
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-rule px-3">
        <Link
          href="/home"
          aria-label="Nested home"
          data-focus-hide
          className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink hover:text-[var(--color-accent-text)]"
        >
          Nested
        </Link>
        <span data-focus-hide>
          <SidebarToggle />
        </span>

        <div className="ml-auto flex items-center gap-4" data-focus-hide>
          <Link
            href="/settings/shortcuts"
            title="Keyboard shortcuts"
            className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint hover:text-ink"
          >
            keys
          </Link>
          <Link
            href="/settings/suggestions"
            title="Send a suggestion"
            className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint hover:text-ink"
          >
            suggest
          </Link>

          {profile.data?.is_admin ? (
            <Link
              href="/settings/admin"
              title="Admin panel"
              className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-accent-text)] hover:text-ink"
            >
              admin
            </Link>
          ) : null}

          <Link
            href="/settings"
            aria-label="Account settings"
            title="Account settings"
            className="group flex h-7 items-center gap-2"
          >
            {profile.data?.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.data.avatar}
                alt=""
                className="h-6 w-6 border border-rule object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center border border-rule font-mono text-[9px] uppercase text-ink-faint group-hover:border-rule-strong">
                {(profile.data?.display_name ?? user.email ?? "?").slice(0, 1)}
              </span>
            )}
            <span className="hidden max-w-[160px] truncate font-mono text-[10px] uppercase tracking-[0.08em] text-ink-faint group-hover:text-ink sm:inline">
              {profile.data?.display_name ?? user.email}
            </span>
          </Link>

          <span aria-hidden="true" className="h-4 w-px bg-rule" />

          <form action={signOut}>
            <button
              type="submit"
              className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint hover:text-ink"
            >
              Sign out
            </button>
          </form>
        </div>

        <div className="ml-auto md:ml-0">
          <FocusToggle />
        </div>
      </header>

      <CommandPalette folders={folders} files={files} />

      <div className="flex min-h-0 flex-1">
        <SidebarShell>
          <WorkspaceTree folders={folders} files={files} selectedId={selectedId} />
        </SidebarShell>

        <div className="flex min-w-0 flex-1 flex-col">
          <FileTabs files={files} activeId={selectedId} splitId={splitId} />

          {diffMode && openFile && splitFile ? (
            <FileDiff left={openFile} right={splitFile} />
          ) : (
          <div className="flex min-h-0 flex-1">
            {openFile ? (
              <FilePane
                key={`${openFile.id}:${query.r ?? "0"}`}
                file={openFile}
                userId={user.id}
                settings={settings}
                openVersions={query.versions === "1"}
                path={ancestry(openFile.folder_id)}
                files={files}
                initialLine={query.line ? Number(query.line) : undefined}
              />
            ) : (
              <section className="flex min-w-0 flex-1 items-center justify-center px-6">
                <div className="max-w-sm">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    no entry open
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-dim">
                    {files.length === 0
                      ? "This account has no files yet. Create a project, then a file inside it."
                      : "Select a file from the left. Arrow keys navigate; Enter opens."}
                  </p>
                </div>
              </section>
            )}

            {splitFile ? (
              <>
                <div aria-hidden="true" className="w-px shrink-0 bg-rule" />
                <FilePane
                  key={`${splitFile.id}:split`}
                  file={splitFile}
                  userId={user.id}
                  settings={settings}
                  openVersions={false}
                  isPrimary={false}
                  path={ancestry(splitFile.folder_id)}
                  files={files}
                />
              </>
            ) : null}
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
