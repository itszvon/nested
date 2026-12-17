/**
 * Every keyboard binding in the app, in one place. The cmd shortcuts page
 * renders this list; add a row here when a binding is added.
 */

export type Shortcut = {
  keys: string;
  command: string;
  context: string;
};

export type ShortcutGroup = {
  title: string;
  items: Shortcut[];
};

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Workspace",
    items: [
      { keys: "Ctrl/Cmd+K", command: "Open the command palette (names, contents, versions, actions)", context: "Files view" },
      { keys: "Ctrl/Cmd+Shift+F", command: "Toggle focus mode", context: "Files view" },
      { keys: "Ctrl/Cmd+Shift+T", command: "Reopen the last closed tab", context: "Files view" },
      { keys: "Ctrl/Cmd+S", command: "Save the open file", context: "Editor" },
      { keys: "Ctrl/Cmd+Enter", command: "Run the open code file", context: "Editor" },
      { keys: "Ctrl/Cmd+G", command: "Go to line", context: "Editor" },
    ],
  },
  {
    title: "File tree",
    items: [
      { keys: "↑ / ↓", command: "Move through visible rows", context: "Tree focused" },
      { keys: "→", command: "Expand a folder, then step into its first child", context: "Tree focused" },
      { keys: "←", command: "Collapse a folder, or jump to the parent row", context: "Tree focused" },
      { keys: "Enter", command: "Open a file or toggle a folder", context: "Tree focused" },
      { keys: "Space", command: "Tick a row in select mode; otherwise same as Enter", context: "Tree focused" },
      { keys: "F2", command: "Rename the focused row", context: "Tree focused" },
      { keys: "Delete", command: "Move the focused row (or selection) to trash", context: "Tree focused" },
      { keys: "Home / End", command: "Jump to the first or last row", context: "Tree focused" },
      { keys: "Ctrl/Cmd+A", command: "Select every row", context: "Select mode on" },
      { keys: "Escape", command: "Close the row menu", context: "Tree focused" },
    ],
  },
  {
    title: "Editor",
    items: [
      { keys: "Ctrl/Cmd+Z", command: "Undo", context: "Editor" },
      { keys: "Ctrl/Cmd+Shift+Z", command: "Redo (Ctrl+Y also works)", context: "Editor" },
      { keys: "Ctrl/Cmd+B", command: "Bold the selection", context: "Markdown files" },
      { keys: "Ctrl/Cmd+I", command: "Italicise the selection", context: "Markdown files" },
      { keys: "Ctrl/Cmd+F", command: "Open the search panel", context: "Editor" },
      { keys: "Ctrl/Cmd+G", command: "Go to line", context: "Editor" },
      { keys: "Tab", command: "Indent at the caret, or indent every selected line", context: "Editor" },
      { keys: "Escape, then Tab", command: "Leave the editor (Tab alone indents)", context: "Editor" },
      { keys: "Enter", command: "Commit a rename", context: "Renaming a tree row" },
      { keys: "Escape", command: "Cancel a rename", context: "Renaming a tree row" },
    ],
  },
  {
    title: "Dialogs",
    items: [
      { keys: "Tab / Shift+Tab", command: "Move between controls inside the dialog", context: "Dialog open" },
      { keys: "Escape", command: "Close the dialog", context: "Dialog open" },
      { keys: "Enter", command: "Submit the focused form", context: "Dialog open" },
    ],
  },
  {
    title: "Markdown toolbar",
    items: [
      { keys: "B", command: "Wrap the selection in ** (bold)", context: "Toolbar button" },
      { keys: "I", command: "Wrap the selection in _ (italic)", context: "Toolbar button" },
      { keys: "H1 / H2", command: "Prefix the line with # or ## (toggles off)", context: "Toolbar button" },
      { keys: "•", command: "Prefix the line with - ", context: "Toolbar button" },
      { keys: "`", command: "Wrap the selection in backticks", context: "Toolbar button" },
    ],
  },
];
