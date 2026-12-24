import { INSERT_ITEMS } from "../editor/blocks";
import type { NamesOf } from "./commands";
import type { EditorInputs, PanelId } from "./editor";

const PANEL_NAMES: Record<PanelId, { label: string; keywords?: string[] }> = {
  files: { label: "Files", keywords: ["documents", "explorer"] },
  outline: { label: "Outline", keywords: ["headings", "contents"] },
  find: { label: "Find", keywords: ["replace", "search"] },
  history: { label: "History", keywords: ["versions", "restore"] },
  block: { label: "Block" },
  document: { label: "Document", keywords: ["title", "summary", "cover", "topic", "metadata"] },
  checks: { label: "Checks", keywords: ["problems", "before publishing"] },
  ai: { label: "AI", keywords: ["assistant"] },
  tools: { label: "Tools" },
  start: { label: "Start a post" },
};

/** What each action of the editor is called where actions are found by name. */
export const EDITOR_NAMES: NamesOf<EditorInputs> = {
  "editor.save": [{ id: "editor-save", label: "Save now", keys: "⌘S", listed: true }],
  "editor.setPreview": [{ id: "editor-preview", label: "Toggle preview", keys: "⌘P", listed: true }],
  "editor.setTypewriter": [{ id: "editor-typewriter", label: "Toggle typewriter mode", keywords: ["focus", "center", "dim", "writing"], listed: true }],
  "editor.publish": [
    { id: "editor-publish", label: "Publish", sub: "make it public now", keys: "⌘⇧P", keywords: ["release", "ship", "go live"], listed: true, input: { mode: "now" } },
    { id: "editor-schedule", label: "Schedule publishing", sub: "pick a date and time", keywords: ["later", "queue"], listed: true, input: { mode: "schedule" } },
  ],
  "editor.unpublish": [{ id: "editor-unpublish", label: "Unpublish", sub: "move it back to drafts", keywords: ["draft", "hide", "take down"], listed: true }],

  "editor.toggleView": [{ id: "editor-view", label: "Switch between visual and Markdown", keys: "⌘⇧M", keywords: ["source", "view"] }],
  "editor.setView": { because: "toggleView offers both views" },
  "editor.openPanel": (Object.keys(PANEL_NAMES) as PanelId[]).map((panel) => ({ id: `editor-panel-${panel}`, label: `Show the ${PANEL_NAMES[panel].label} panel`, keywords: PANEL_NAMES[panel].keywords, input: { panel } })),
  "editor.togglePanel": [
    { id: "editor-left-panel", label: "Toggle the left panel", keys: "⌘\\", input: { side: "left" } },
    { id: "editor-right-panel", label: "Toggle the right panel", keys: "⌥⌘\\", input: { side: "right" } },
  ],
  "editor.selectActivity": { because: "openPanel offers the same panels" },
  "editor.closePanels": [{ id: "editor-close-panels", label: "Close both panels", keywords: ["wide", "room"] }],
  "editor.toggleZen": [{ id: "editor-zen", label: "Only the page", sub: "hide everything around the draft", keys: "⌘.", keywords: ["zen", "focus", "distraction free"] }],
  "editor.toggleShortcuts": [{ id: "editor-shortcuts", label: "Editor shortcuts", keys: "⌘/", keywords: ["keys", "help"] }],
  "editor.goTo": { because: "it needs a place in the draft" },
  "editor.find": { because: "openPanel offers the same panels" },
  "editor.closeTab": { because: "it needs a tab" },
  "editor.openLink": [{ id: "editor-link", label: "Link the selected words", keys: "⌘K", keywords: ["url"] }],
  "editor.openInsertMenu": { because: "it needs a button to open beside" },
  "editor.openMedia": [{ id: "editor-media", label: "Insert a picture from the library", keywords: ["image", "media", "photo"], input: { mode: "library" } }],
  "editor.setGrammar": [{ id: "editor-grammar", label: "Toggle the grammar check", keywords: ["spelling", "style", "underlines"] }],
  "editor.moveView": [
    { id: "editor-outline-left", label: "Move Outline to the left", input: { view: "outline", to: "left" } },
    { id: "editor-outline-right", label: "Move Outline to the right", input: { view: "outline", to: "right" } },
    { id: "editor-checks-left", label: "Move Checks to the left", input: { view: "checks", to: "left" } },
    { id: "editor-checks-right", label: "Move Checks to the right", input: { view: "checks", to: "right" } },
    { id: "editor-ai-left", label: "Move AI to the left", input: { view: "ai", to: "left" } },
    { id: "editor-ai-right", label: "Move AI to the right", input: { view: "ai", to: "right" } },
  ],

  "editor.setBlockStyle": [
    { id: "editor-paragraph", label: "Turn into a paragraph", keys: "⌘⌥0", keywords: ["text"], input: { style: "paragraph" } },
    { id: "editor-h1", label: "Turn into heading 1", keys: "⌘⌥1", input: { style: "h1" } },
    { id: "editor-h2", label: "Turn into heading 2", keys: "⌘⌥2", input: { style: "h2" } },
    { id: "editor-h3", label: "Turn into heading 3", keys: "⌘⌥3", input: { style: "h3" } },
    { id: "editor-quote", label: "Turn into a quote", keys: "⌘⇧B", input: { style: "quote" } },
    { id: "editor-code", label: "Turn into a code block", keys: "⌘⌥C", input: { style: "code" } },
  ],
  "editor.toggleMark": [
    { id: "editor-bold", label: "Bold", keys: "⌘B", input: { mark: "bold" } },
    { id: "editor-italic", label: "Italic", keys: "⌘I", input: { mark: "italic" } },
    { id: "editor-strike", label: "Strikethrough", keys: "⌘⇧S", input: { mark: "strike" } },
    { id: "editor-inline-code", label: "Inline code", keys: "⌘E", input: { mark: "code" } },
  ],
  "editor.toggleWikilink": [{ id: "editor-wikilink", label: "Link to one of your posts", keywords: ["wikilink", "internal"] }],
  "editor.toggleList": [
    { id: "editor-bullets", label: "Bulleted list", input: { list: "bullet" } },
    { id: "editor-numbers", label: "Numbered list", input: { list: "ordered" } },
    { id: "editor-todos", label: "To-do list", keywords: ["task", "checkbox"], input: { list: "task" } },
  ],
  "editor.insertTable": [{ id: "editor-table", label: "Insert a table" }],
  "editor.insertMarkdown": { because: "it needs the text to insert" },
  "editor.insertItem": INSERT_ITEMS.map((item) => ({ id: `insert-${item.id}`, label: `Insert ${item.label}`, sub: item.hint, keywords: ["block", "template", "add", item.keywords], input: { item: item.id } })),
  "editor.insertBlockBelow": { because: "it needs the block to insert below" },
  "editor.moveBlock": [
    { id: "editor-move-up", label: "Move the block up", keys: "⌥↑", input: { direction: "up" } },
    { id: "editor-move-down", label: "Move the block down", keys: "⌥↓", input: { direction: "down" } },
  ],
  "editor.duplicateBlock": [{ id: "editor-duplicate", label: "Duplicate the block", keys: "⌘D" }],
  "editor.deleteBlock": [{ id: "editor-delete-block", label: "Delete the block", keywords: ["remove"] }],
  "editor.selectBlocks": [{ id: "editor-select-blocks", label: "Select whole blocks" }],
  "editor.moveSection": { because: "it needs a section and where it goes" },
  "editor.replace": { because: "it needs the words to replace" },
  "editor.undo": [{ id: "editor-undo", label: "Undo in the draft", keys: "⌘Z" }],
  "editor.redo": [{ id: "editor-redo", label: "Redo in the draft", keys: "⌘⇧Z" }],
  "editor.setPurpose": { because: "it needs a heading and its line" },
  "editor.setFields": { because: "it needs the fields and their values" },
};
