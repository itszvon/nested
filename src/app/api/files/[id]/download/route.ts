import { createClient, getCurrentUser } from "@/lib/supabase/server";

/**
 * One file, as a download. The project export is a zip; this is the "just give
 * me this file" case.
 *
 * `?as=md` converts: a code file becomes a fenced Markdown block, and any
 * extension is rewritten to `.md`. Plain downloads keep the original name.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const supabase = await createClient();

  const { data } = await supabase
    .from("files")
    .select("name, content, kind, language")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!data) return new Response("File not found", { status: 404 });

  const asMarkdown = new URL(request.url).searchParams.get("as") === "md";
  const content = data.content ?? "";

  let body = content;
  let name = data.name;

  if (asMarkdown) {
    name = data.name.replace(/\.[^./]+$/, "") + ".md";
    if (data.kind === "code") {
      body = "```" + (data.language ?? "") + "\n" + content + "\n```\n";
    }
  }

  // Quoted filename: strip anything that could break the header.
  const filename = name.replace(/["\\\r\n]/g, "-");

  return new Response(body, {
    headers: {
      "Content-Type": asMarkdown ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
