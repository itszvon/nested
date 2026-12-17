"use client";

import { useEffect, useRef } from "react";
import { Compartment, EditorState, RangeSetBuilder, type Extension } from "@codemirror/state";
import { markdownKeymap } from "@/lib/markdown-format";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo,
  undo,
} from "@codemirror/commands";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  HighlightStyle,
  defaultHighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { oneDarkHighlightStyle } from "@codemirror/theme-one-dark";
import { tags } from "@lezer/highlight";
import { lintGutter, linter, type Diagnostic } from "@codemirror/lint";
import { StreamLanguage, language, syntaxTree } from "@codemirror/language";
import { heuristicFindings, jsonFindings, type Finding } from "@/lib/checks";
import type { EditorSettings } from "@/lib/settings";
import { isLightTheme } from "@/lib/themes";

// One-dark paints plain strings cyan once the Python grammar tags them as
// special(string), which reads as "not a string" next to f-strings. Every
// string-like tag is pinned to the same green, whichever grammar is loaded.
const greenStrings = HighlightStyle.define([
  {
    tag: [
      tags.string,
      tags.special(tags.string),
      tags.character,
      tags.docString,
      tags.processingInstruction,
      tags.inserted,
    ],
    color: "#98c379",
  },
]);

// The Python grammar tags an f-string's body as `operator`, so one-dark paints
// it cyan while ordinary strings are green. Marking the whole FormatString (the
// prefix, quotes, text and every {hole}) and forcing one colour makes the
// literal read exactly like a plain string.
const stringMark = Decoration.mark({ class: "cm-format-string" });

function buildReplacementDecorations(view: EditorView): DecorationSet {
  const ranges: Array<{ from: number; to: number }> = [];
  const seen = new Set<string>();

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(node) {
        if (node.name !== "FormatString" && node.name !== "ContinuedString") return;
        const key = `${node.from}:${node.to}`;
        if (seen.has(key)) return;
        seen.add(key);
        ranges.push({ from: node.from, to: node.to });
      },
    });
  }

  ranges.sort((a, b) => a.from - b.from || a.to - b.to);

  const builder = new RangeSetBuilder<Decoration>();
  for (const range of ranges) builder.add(range.from, range.to, stringMark);
  return builder.finish();
}

// Indent guides: one faint rule per tab stop of leading whitespace. Drawn as a
// background on the line so it costs no DOM nodes. `ch` units keep it aligned
// with the monospace face at any font size.
function indentDecorations(view: EditorView, tabSize: number): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();

  for (const { from, to } of view.visibleRanges) {
    let position = from;
    while (position <= to) {
      const line = view.state.doc.lineAt(position);
      let columns = 0;

      for (const character of line.text) {
        if (character === " ") columns += 1;
        else if (character === "\t") columns += tabSize - (columns % tabSize);
        else break;
      }

      if (columns > 0) {
        const style =
          "background-image: repeating-linear-gradient(to right, rgba(255,255,255,0.07) 0 1px, transparent 1px " +
          tabSize +
          "ch); background-size: " +
          columns +
          "ch 100%; background-repeat: no-repeat;";
        builder.add(line.from, line.from, Decoration.line({ attributes: { style } }));
      }

      if (line.to + 1 > to) break;
      position = line.to + 1;
    }
  }

  return builder.finish();
}

function indentGuides(tabSize: number) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = indentDecorations(view, tabSize);
      }

      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = indentDecorations(update.view, tabSize);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}

// Rainbow brackets: depth is counted from the syntax tree, so brackets inside
// strings and comments are never coloured. Three colours cycle.
function bracketDecorations(view: EditorView): DecorationSet {
  const found: Array<{ from: number; to: number; depth: number }> = [];
  const tree = syntaxTree(view.state);
  let depth = 0;

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter(node) {
        if (node.to - node.from !== 1) return;
        const character = view.state.doc.sliceString(node.from, node.to);

        if (character === "(" || character === "[" || character === "{") {
          found.push({ from: node.from, to: node.to, depth });
          depth += 1;
        } else if (character === ")" || character === "]" || character === "}") {
          depth = Math.max(0, depth - 1);
          found.push({ from: node.from, to: node.to, depth });
        }
      },
    });
  }

  found.sort((a, b) => a.from - b.from);

  const builder = new RangeSetBuilder<Decoration>();
  for (const item of found) {
    builder.add(
      item.from,
      item.to,
      Decoration.mark({ class: `cm-bracket-${(item.depth % 3) + 1}` }),
    );
  }
  return builder.finish();
}

const bracketColors = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = bracketDecorations(view);
    }

    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.startState.facet(language) !== update.state.facet(language)
      ) {
        this.decorations = bracketDecorations(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const fStringReplacements = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildReplacementDecorations(view);
    }

    update(update: ViewUpdate) {
      // Rebuild when the grammar changes too: the language is imported lazily,
      // so the first build can run before f-strings can be recognised.
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.startState.facet(language) !== update.state.facet(language)
      ) {
        this.decorations = buildReplacementDecorations(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

function makeTheme(fontSize: number, light: boolean) {
  return EditorView.theme(
  {
    "&": {
      backgroundColor: "transparent",
      color: "var(--color-ink)",
      height: "100%",
      fontSize: `${fontSize}px`,
    },
    ".cm-scroller": {
      fontFamily: "var(--editor-font, var(--font-mono))",

      lineHeight: "1.65",
      overflow: "auto",
    },
    ".cm-content": {
      padding: "12px 0 45vh 0",
      caretColor: "var(--color-accent)",
    },
    ".cm-gutters": {
      backgroundColor: "transparent",
      color: "var(--color-ink-faint)",
      border: "none",
      paddingRight: "4px",
    },
    // Higher specificity than the highlight classes, so the prefix, quotes,
    // text and every interpolation hole stay string-green.
    ".cm-format-string, .cm-format-string *": {
      color: light ? "#2f7d3f !important" : "#98c379 !important",
    },
    ".cm-bracket-1": { color: light ? "#9a6700" : "#e5c07b" },
    ".cm-bracket-2": { color: light ? "#0b6e99" : "#56b6c2" },
    ".cm-bracket-3": { color: light ? "#8250df" : "#c678dd" },
    ".cm-activeLine": {
      backgroundColor: light ? "rgba(0,0,0,0.035)" : "rgba(255,255,255,0.025)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
      color: "var(--color-ink-dim)",
    },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
      { backgroundColor: light ? "rgba(168,68,47,0.18)" : "rgba(168,68,47,0.32)" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--color-accent)" },
    ".cm-searchMatch": { backgroundColor: "rgba(168,68,47,0.22)" },
    ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "rgba(168,68,47,0.4)" },
    ".cm-panels": {
      backgroundColor: "var(--color-panel)",
      color: "var(--color-ink)",
      borderColor: "var(--color-rule)",
    },
    ".cm-panels input, .cm-panels button": {
      backgroundColor: "var(--color-ground)",
      color: "var(--color-ink)",
      border: "1px solid var(--color-rule)",
    },
    ".cm-tooltip": {
      backgroundColor: "var(--color-panel)",
      border: "1px solid var(--color-rule-strong)",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": {
      backgroundColor: "var(--color-accent-dim)",
      color: "var(--color-ink)",
    },
  },
  { dark: !light },
  );
}

async function loadLanguage(language: string | null): Promise<Extension[]> {
  switch (language) {
    case "python":
      return [(await import("@codemirror/lang-python")).python()];
    case "java":
      return [(await import("@codemirror/lang-java")).java()];
    case "javascript":
      return [(await import("@codemirror/lang-javascript")).javascript()];
    case "typescript":
      return [(await import("@codemirror/lang-javascript")).javascript({ typescript: true })];
    case "go":
      return [(await import("@codemirror/lang-go")).go()];
    case "rust":
      return [(await import("@codemirror/lang-rust")).rust()];
    case "sql":
      return [(await import("@codemirror/lang-sql")).sql()];
    case "bash": {
      const [{ StreamLanguage }, { shell }] = await Promise.all([
        import("@codemirror/language"),
        import("@codemirror/legacy-modes/mode/shell"),
      ]);
      return [StreamLanguage.define(shell)];
    }
    case "html":
      return [(await import("@codemirror/lang-html")).html()];
    case "css":
      return [(await import("@codemirror/lang-css")).css()];
    case "cpp":
      return [(await import("@codemirror/lang-cpp")).cpp()];
    case "json":
      return [(await import("@codemirror/lang-json")).json()];
    case "yaml":
      return [(await import("@codemirror/lang-yaml")).yaml()];
    default:
      return [];
  }
}

export type EditorIssue = {
  from: number;
  to: number;
  line: number;
  severity: "error" | "warning" | "info";
  message: string;
};

/**
 * Diagnostics come from three sources: a real parser for JSON/YAML, the
 * grammar's error nodes for the rest, and the language-aware heuristics. Every
 * message names what fired; nothing claims to type-check.
 */
function buildLinter(
  language: string | null,
  report: (issues: EditorIssue[]) => void,
) {
  return linter(
    async (view) => {
      const text = view.state.doc.toString();
      const findings: Finding[] = [];
      let parserHandled = false;

      if (language === "json") {
        findings.push(...jsonFindings(text));
        parserHandled = true;
      } else if (language === "yaml") {
        try {
          const { load } = await import("js-yaml");
          load(text);
        } catch (error) {
          const failure = error as {
            mark?: { line: number; column: number };
            reason?: string;
            message?: string;
          };
          const lineIndex = failure.mark?.line ?? 0;
          const column = failure.mark?.column ?? 0;
          const starts = [0];
          for (let index = 0; index < text.length; index++) {
            if (text[index] === "\n") starts.push(index + 1);
          }
          const from = (starts[lineIndex] ?? 0) + column;
          findings.push({
            from: Math.min(from, text.length),
            to: Math.min(from + 1, text.length),
            severity: "error",
            message: `Invalid YAML: ${failure.reason ?? failure.message ?? "syntax error"}`,
          });
        }
        parserHandled = true;
      }

      if (!parserHandled) {
        const errors: Array<{ from: number; to: number }> = [];
        syntaxTree(view.state).iterate({
          enter(node) {
            if (!node.type.isError) return;
            errors.push({ from: node.from, to: Math.max(node.to, node.from + 1) });
          },
        });

        // The grammar often reports a parent and its children; keep the widest
        // once, so one mistake is one message.
        const kept: Array<{ from: number; to: number }> = [];
        for (const error of errors.sort((a, b) => a.from - b.from || b.to - a.to)) {
          if (kept.some((done) => error.from >= done.from && error.to <= done.to)) continue;
          kept.push(error);
        }

        for (const error of kept) {
          const snippet = text
            .slice(error.from, Math.min(error.to, error.from + 30))
            .split("\n")[0]
            .trim();
          findings.push({
            from: error.from,
            to: error.to,
            severity: "error",
            message: snippet ? `Unexpected “${snippet}”` : "Syntax error",
          });
        }
      }

      findings.push(...heuristicFindings(text, language));

      const issues: EditorIssue[] = findings.map((finding) => ({
        ...finding,
        line: view.state.doc.lineAt(Math.min(finding.from, view.state.doc.length)).number,
      }));
      report(issues);

      return findings as Diagnostic[];
    },
    { delay: 400 },
  );
}

export function CodeEditor({
  kind,
  language,
  initialText,
  settings,
  onChange,
  onView,
  onDiagnostics,
}: {
  kind: "markdown" | "code";
  language: string | null;
  initialText: string;
  settings: EditorSettings;
  onChange: (text: string) => void;
  onView: (view: EditorView | null) => void;
  onDiagnostics?: (issues: EditorIssue[]) => void;
}) {  
  const host = useRef<HTMLDivElement>(null);
  const languageSlot = useRef(new Compartment());
  const changeHandler = useRef(onChange);
  const diagnosticsHandler = useRef(onDiagnostics);

  // Mirror the latest props after paint; the editor's listeners read them.
  useEffect(() => {
    changeHandler.current = onChange;
    diagnosticsHandler.current = onDiagnostics;
  });

  useEffect(() => {
    if (!host.current) return;

    const isCode = kind === "code";
    const light = isLightTheme(settings.theme);

    const state = EditorState.create({
      doc: initialText,
      extensions: [
        history({ minDepth: 1000, newGroupDelay: 400 }),
        drawSelection(),
        dropCursor(),
        ...(settings.highlightActiveLine ? [highlightActiveLine()] : []),
        highlightSelectionMatches(),
        // Typing aids belong to code. In prose they fight the writer: a bracket
        // inserts its partner, a word opens a completion box, and a newline
        // re-indents. Text files are plain, as the spec promises.
        ...(isCode
          ? [
              EditorState.allowMultipleSelections.of(true),
              rectangularSelection(),
              indentOnInput(),
              bracketMatching(),
              closeBrackets(),
              autocompletion(),
            ]
          : settings.spellcheck
            ? [
                // CodeMirror turns spellcheck off by default; prose wants it on.
                EditorView.contentAttributes.of({
                  spellcheck: "true",
                  autocorrect: "on",
                  ...(settings.spellLanguage !== "auto"
                    ? { lang: settings.spellLanguage }
                    : {}),
                }),
              ]
            : []),
        ...(light
          ? [syntaxHighlighting(defaultHighlightStyle)]
          : [syntaxHighlighting(oneDarkHighlightStyle), syntaxHighlighting(greenStrings)]),
        fStringReplacements,
        ...(isCode && settings.indentGuides ? [indentGuides(settings.tabSize)] : []),
        ...(isCode && settings.rainbowBrackets ? [bracketColors] : []),
        makeTheme(settings.fontSize, light),
        EditorState.tabSize.of(settings.tabSize),
        keymap.of([
          // Tab indents, so Escape is the documented way out of the editor: the
          // next Tab moves focus like a normal control (WCAG 2.1.2). It must
          // come first, because defaultKeymap binds Escape to simplifySelection
          // and would otherwise swallow it. Returning false lets that still run.
          {
            key: "Escape",
            run: (view) => {
              view.setTabFocusMode(2000);
              return false;
            },
          },
          ...(isCode ? closeBracketsKeymap : []),
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...(isCode ? completionKeymap : []),
          ...foldKeymap,
          // Bold and italic belong to Markdown; code files keep their own set.
          ...(isCode ? [] : markdownKeymap),
          indentWithTab,
        ]),
        // Text files are plain: wrapping on, no gutter, no folding, no
        // highlighting. Code files get the full instrument panel.
        ...(isCode
          ? [
              ...(settings.lineNumbers ? [lineNumbers()] : []),
              ...(settings.highlightActiveLine ? [highlightActiveLineGutter()] : []),
              foldGutter(),
            ]
          : [EditorView.lineWrapping]),
        ...(settings.wordWrap ? [EditorView.lineWrapping] : []),
        ...(isCode
          ? [
              lintGutter(),
              buildLinter(language, (issues) => diagnosticsHandler.current?.(issues)),
            ]
          : []),
        languageSlot.current.of([]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changeHandler.current(update.state.doc.toString());
        }),
      ],
    });

    const view = new EditorView({ state, parent: host.current });
    onView(view);

    // Opening a file should leave the caret in the document, not on the tree
    // row or tab that opened it. Skip it when a dialog or another field is
    // already taking input, so a file opened with ?versions=1 does not pull
    // focus out of the version dialog.
    const active = document.activeElement as HTMLElement | null;
    const busyElsewhere = Boolean(
      active &&
        (active.closest('[role="dialog"]') ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)),
    );
    if (!busyElsewhere) view.focus();

    // The toolbar lives outside this dynamic chunk. It dispatches these two
    // events on the editor's own DOM node, so the right pane responds and the
    // main bundle never has to import CodeMirror.
    const commandUndo = () => undo(view);
    const commandRedo = () => redo(view);
    view.dom.addEventListener("nested:undo", commandUndo);
    view.dom.addEventListener("nested:redo", commandRedo);

    // Browsers do not always hand focus back to a contenteditable after the
    // window loses it (alt-tab, another app, a native dialog). Chrome can
    // leave `document.activeElement` on <body> while the editor still looks
    // focused, so key events go nowhere until focus() runs again. Track focus
    // on the editor element itself: a window blur does not blur the element,
    // but moving to another control does.
    let wasEditing = false;

    const onEditorFocus = () => {
      wasEditing = true;
    };

    // relatedTarget is null when focus goes to the browser chrome rather than
    // to another control on the page. Only that case should reclaim focus.
    const onEditorBlur = (event: FocusEvent) => {
      wasEditing = event.relatedTarget === null;
    };

    const restoreFocus = () => {
      if (!wasEditing) return;
      const now = document.activeElement;
      const mine = now === view.contentDOM;
      if (!mine && now && now !== document.body) return;
      // When the editor still owns DOM focus but the window went away and
      // came back, re-entering is required: Chrome can keep a broken input
      // state where the caret moves but typed characters are dropped.
      if (mine) view.contentDOM.blur();
      view.focus();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") restoreFocus();
    };

    view.contentDOM.addEventListener("focus", onEditorFocus);
    view.contentDOM.addEventListener("blur", onEditorBlur);
    window.addEventListener("focus", restoreFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const destroy = () => {
      view.dom.removeEventListener("nested:undo", commandUndo);
      view.dom.removeEventListener("nested:redo", commandRedo);
      view.contentDOM.removeEventListener("focus", onEditorFocus);
      view.contentDOM.removeEventListener("blur", onEditorBlur);
      window.removeEventListener("focus", restoreFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      onView(null);
      view.destroy();
    };

    // Language packs are large; load only the one this file needs.
    if (isCode && language) {
      let cancelled = false;
      void loadLanguage(language).then((extensions) => {
        if (cancelled) return;
        view.dispatch({
          effects: languageSlot.current.reconfigure(extensions),
        });
      });
      return () => {
        cancelled = true;
        destroy();
      };
    }

    return destroy;
    // The parent remounts with a new key per file, so this runs once per file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="h-full overflow-hidden" />;
}
