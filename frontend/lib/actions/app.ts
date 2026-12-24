import { isAdminPage } from "../adminPages";
import { pageKind } from "../agent/looking";
import { fieldInWords, fillField, openFields } from "./fields";
import { listInWords, openLists, type PageList } from "./lists";
import type { PageSurface } from "./surfaces";
import { always, done, NOTHING, refused, type Action } from "./types";

const SELECTION_LIMIT = 2000;
/** About 3,000 words: a long draft's start and most of an ordinary page, without filling the model's window. */
const CONTENT_LIMIT = 20000;

/** What only the registry knows: the ui tools that can run now, and the open editor in words (null when none is open). */
type Around = { tools: () => string[]; editor: () => object | null };

const snapshot = (around: Around): Action<PageSurface, Record<string, never>> => ({
  id: "ui.snapshot",
  tier: "T0",
  agent: {
    tool: "ui.snapshot",
    title: "Look at the open page",
    description:
      "What the owner has open right now: the page's address and kind, its title, the words they have selected and the page's own text (the whole Markdown of a draft in the editor; what is on screen on other pages, cut when long). On a page with a list, `lists` names its filters with their choices, the rows on screen and which are ticked; on a page with a form, `fields` names its fields and what they hold. A password or a key is only said to be there. In the editor it also says which view, panels and tabs are open, the document's blocks (`cursor_at` is the outline entry the cursor is in) and which ui tools can run now. Read only.",
  },
  input: NOTHING,
  enabled: always,
  run: (surface) => {
    const page = surface.read();
    const selection = page.selection.trim();
    const editor = around.editor();
    const lists = openLists().map(listInWords);
    const fields = openFields().map(fieldInWords);
    const seen = {
      path: page.pathname,
      kind: pageKind(page.pathname),
      title: page.title,
      selection: selection.slice(0, SELECTION_LIMIT),
      selection_cut: selection.length > SELECTION_LIMIT,
      content: page.text.slice(0, CONTENT_LIMIT),
      content_cut: page.text.length > CONTENT_LIMIT,
      ...(editor ? { editor } : {}),
      ...(lists.length > 0 ? { lists } : {}),
      ...(fields.length > 0 ? { fields } : {}),
      available_tools: around.tools(),
    };
    return { ok: true, content: seen, outside: page.outside };
  },
});

const openPage: Action<PageSurface, { path: string }> = {
  id: "ui.open_page",
  tier: "T0",
  agent: {
    tool: "ui.open_page",
    title: "Open an admin page",
    description: "Takes the owner to another page of the admin area. It changes nothing on the site and works only for the pages listed under Admin pages.",
  },
  input: { type: "object", properties: { path: { type: "string", description: "One of the admin pages, such as /admin/calendar" } }, required: ["path"], additionalProperties: false },
  enabled: always,
  run: (surface, { path }) => {
    if (!isAdminPage(path)) return refused("There is no admin page at that address. Use one of the admin pages listed for you.");
    surface.navigate(path);
    return done({ opened: path });
  },
};

/** The list that is meant: the one named, or the only one there is. */
function listNamed(name: string | undefined): PageList | string {
  const lists = openLists();
  if (lists.length === 0) return "There is no list on this page.";
  const found = name === undefined && lists.length === 1 ? lists[0] : lists.find((list) => list.id === name);
  return found ?? `Say which list: ${lists.map((list) => list.id).join(", ")}.`;
}

const LIST = { type: "string", description: "The list's name in ui.snapshot; needed only when the page has several" } as const;

const setFilter: Action<PageSurface, { list?: string; filter: string; value: string }> = {
  id: "ui.set_filter",
  tier: "T0",
  agent: {
    tool: "ui.set_filter",
    title: "Set a filter",
    description:
      "Sets one filter, the search or the sort of the list on the open admin page, as the owner would. ui.snapshot names the filters and their choices. An empty value clears it. Look again afterwards to see what is left.",
  },
  input: {
    type: "object",
    properties: { list: LIST, filter: { type: "string", description: "The filter's name in ui.snapshot" }, value: { type: "string", description: "One of its choices, or the words to look for; empty clears it" } },
    required: ["filter", "value"],
    additionalProperties: false,
  },
  enabled: () => openLists().some((list) => list.filters.length > 0) || "There is nothing to filter on this page.",
  run: (_, { list: name, filter: id, value }) => {
    const list = listNamed(name);
    if (typeof list === "string") return refused(list);
    const filter = list.filters.find((candidate) => candidate.id === id);
    if (!filter) return refused(`That list has no such filter. It has ${list.filters.map((candidate) => candidate.id).join(", ") || "none"}.`);
    const wanted = value.trim() === "" ? filter.cleared : value.trim();
    if (filter.choices && !filter.choices.some((choice) => choice.value === wanted)) return refused(`${filter.label} is one of ${filter.choices.map((choice) => choice.value).join(", ")}.`);
    filter.set(wanted);
    return done({ list: list.id, filter: filter.id, value: wanted });
  },
};

const MOST_ROWS = 100;

const selectRows: Action<PageSurface, { list?: string; rows: string[] }> = {
  id: "ui.select_rows",
  tier: "T0",
  agent: {
    tool: "ui.select_rows",
    title: "Tick rows",
    description:
      "Ticks these rows of the list on the open admin page and unticks the others, so the owner can use the page's own buttons on them. Only rows on screen, by their id in ui.snapshot; an empty list unticks all. It presses no button: say which one the owner may press.",
  },
  input: {
    type: "object",
    properties: { list: LIST, rows: { type: "array", items: { type: "string" }, maxItems: MOST_ROWS, description: "The ids of the rows" } },
    required: ["rows"],
    additionalProperties: false,
  },
  enabled: () => openLists().some((list) => list.ticks) || "No rows can be ticked on this page.",
  run: (_, { list: name, rows }) => {
    const list = listNamed(name);
    if (typeof list === "string") return refused(list);
    if (!list.ticks) return refused("The rows of that list cannot be ticked.");
    const unknown = rows.filter((id) => !list.rows.some((row) => row.id === id));
    if (unknown.length > 0) return refused(`Not on screen: ${unknown.slice(0, 5).join(", ")}. Set the filters so they show, then look again.`);
    list.ticks.set([...new Set(rows)]);
    return done({ list: list.id, ticked: rows.length });
  },
};

const fillIn: Action<PageSurface, { field: string; value: string }> = {
  id: "ui.fill_field",
  tier: "T2",
  agent: {
    tool: "ui.fill_field",
    title: "Fill in a field",
    description:
      "Types a value into one field of the form on the open admin page. Nothing is saved: the field is marked, and the owner reads it and presses Save or Undo, so tell them it waits for that. ui.snapshot names the fields, what they hold and which can be filled. Never for a password or a key.",
  },
  input: {
    type: "object",
    properties: { field: { type: "string", description: "The field's name in ui.snapshot" }, value: { type: "string", description: "The words, one of the field's choices, or on or off for a switch" } },
    required: ["field", "value"],
    additionalProperties: false,
  },
  enabled: () => openFields().length > 0 || "There is no form on this page.",
  run: (_, { field, value }) => {
    const filled = fillField(field, value);
    return filled.ok ? done({ field, was: filled.was, now: filled.now, saved: false }) : refused(filled.message);
  },
};

/** The actions of any page. */
export function pageActions(around: Around) {
  return { snapshot: snapshot(around), openPage, setFilter, selectRows, fillIn };
}
