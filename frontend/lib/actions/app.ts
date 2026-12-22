import { pageKind } from "../agent/looking";
import { describeEditor } from "./editor";
import { currentSurface, type PageSurface } from "./surfaces";
import { always, done, NOTHING, refused, type Action } from "./types";

const SELECTION_LIMIT = 2000;
/** About 3,000 words: a long draft's start and most of an ordinary page, without filling the model's window. */
const CONTENT_LIMIT = 20000;

/** An address the assistant may take the owner to: inside the admin, no scheme, no host, no climbing out. */
export function isAdminPath(path: unknown): path is string {
  return typeof path === "string" && path.length <= 200 && /^\/admin(\/[A-Za-z0-9._~%-]+)*\/?(\?[^#\s]*)?$/.test(path) && !path.includes("..");
}

const snapshot = (available: () => string[]): Action<PageSurface, Record<string, never>> => ({
  id: "ui.snapshot",
  tier: "T0",
  agent: {
    tool: "ui.snapshot",
    title: "Look at the open page",
    description:
      "What the owner has open right now: the page's address and kind, its title, the words they have selected and the page's own text (the whole Markdown of a draft in the editor; what is on screen on other pages, cut when long). In the editor it also says which view, panels and tabs are open, the document's blocks (`cursor_at` is the outline entry the cursor is in) and which ui tools can run now. Read only.",
  },
  input: NOTHING,
  enabled: always,
  run: (surface) => {
    const page = surface.read();
    const selection = page.selection.trim();
    const editor = currentSurface("editor");
    return done({
      path: page.pathname,
      kind: pageKind(page.pathname),
      title: page.title,
      selection: selection.slice(0, SELECTION_LIMIT),
      selection_cut: selection.length > SELECTION_LIMIT,
      content: page.content.slice(0, CONTENT_LIMIT),
      content_cut: page.content.length > CONTENT_LIMIT,
      ...(editor ? { editor: describeEditor(editor) } : {}),
      available_tools: available(),
    });
  },
});

const openPage: Action<PageSurface, { path: string }> = {
  id: "ui.open_page",
  tier: "T0",
  agent: {
    tool: "ui.open_page",
    title: "Open an admin page",
    description: "Takes the owner to another page of the admin area, such as /admin/library or /admin/settings/workflows. It changes nothing on the site and works only for addresses under /admin.",
  },
  input: { type: "object", properties: { path: { type: "string", description: "An address under /admin, such as /admin/library" } }, required: ["path"], additionalProperties: false },
  enabled: always,
  run: (surface, { path }) => {
    if (!isAdminPath(path)) return refused("Only addresses under /admin can be opened.");
    surface.navigate(path);
    return done({ opened: path });
  },
};

/** The actions of any page. `available` names the ui tools that can run now, which only the registry knows. */
export function pageActions(available: () => string[]) {
  return { snapshot: snapshot(available), openPage };
}
