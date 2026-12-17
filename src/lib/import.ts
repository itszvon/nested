/**
 * Turning an uploaded file into a workspace file.
 *
 * Language comes from the extension; anything unknown becomes Markdown, and
 * `.txt` is renamed to `.md` because the editor stores plain text as Markdown.
 */

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  py: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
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
  java: "java",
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

export type ImportShape = {
  name: string;
  kind: "markdown" | "code";
  language: string | null;
};

export function describeImport(original: string): ImportShape {
  // Browsers give only the base name, but be defensive about paths.
  const base = original.split(/[\\/]/).pop()?.trim() || "untitled";
  const extension = base.includes(".") ? base.slice(base.lastIndexOf(".") + 1).toLowerCase() : "";
  const language = LANGUAGE_BY_EXTENSION[extension];

  if (language) {
    return { name: base, kind: "code", language };
  }

  const name = /\.(txt|text)$/i.test(base) ? base.replace(/\.(txt|text)$/i, ".md") : base;
  return { name, kind: "markdown", language: null };
}
