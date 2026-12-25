// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import CodeBlock from "@tiptap/extension-code-block";
import type { Node } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorSurface } from "../../../lib/actions/editor";
import { registerSurface } from "../../../lib/actions/surfaces";
import { adminAiCompose, adminCheckProposal, adminDropItemTalk, adminItemTalks, adminKeepItemTalk } from "../../../lib/admin/client";
import { newTalk, type Talk } from "../../../lib/editor/talk";
import { Bridge } from "../extensions/bridge";
import { ItemTalks, itemTalks, openTalk } from "../extensions/itemTalks";
import { rewriteTask, THREE_VERSIONS } from "./itemTasks";
import { useItemTalks } from "./useItemTalks";
import "../../../lib/actions/editor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Paragraphs and code fences with a blank line between them; enough of the site's renderer for these flows. */
const { renderer } = vi.hoisted(() => {
  const block = (text: string): JSONContent => {
    const fence = /^```(\w*)( run)?\n([\s\S]*)\n```$/.exec(text);
    const content = (words: string) => (words ? [{ type: "text", text: words }] : []);
    return fence ? { type: "codeBlock", attrs: { language: fence[1], runnable: Boolean(fence[2]) }, content: content(fence[3]) } : { type: "paragraph", content: content(text) };
  };
  const written = (node: Node) => (node.type.name === "codeBlock" ? `\`\`\`${node.attrs.language}${node.attrs.runnable ? " run" : ""}\n${node.textContent}\n\`\`\`` : node.textContent);
  return {
    renderer: {
      parse: (markdown: string): JSONContent => ({ type: "doc", content: markdown.split("\n\n").map(block) }),
      serialize: (doc: Node) => Array.from({ length: doc.childCount }, (_, index) => written(doc.child(index))).join("\n\n"),
      render: (markdown: string) => ({ html: / run\n/.test(markdown) ? ' data-run="0"' : "", diagnostics: [], directives: [] }),
      accessIssues: () => [],
      proposalProblems: (markdown: string): string[] => (markdown.includes("<script") ? ["a `<script>` element"] : []),
    },
  };
});
vi.mock("../../../lib/editor/renderWasm", async (original) => ({ ...(await original<object>()), loadedRenderer: () => renderer }));
vi.mock("../../../lib/admin/client", async (original) => ({
  ...(await original<object>()),
  adminAiCompose: vi.fn(),
  adminCheckProposal: vi.fn(),
  adminItemTalks: vi.fn(async () => []),
  adminKeepItemTalk: vi.fn(async () => undefined),
  adminDropItemTalk: vi.fn(async () => undefined),
}));

const FIRST = "The first paragraph is long.";
const SECOND = "The second paragraph stays.";

let editor: Editor;
let root: Root | null = null;
let release: () => void;
let talks: ReturnType<typeof useItemTalks>;
const ask = vi.fn<(instruction: string, text: string) => Promise<string>>();
const notify = vi.fn();
/** Answers the request that is waiting. */
let answer: (markdown: string, said?: string) => Promise<void>;

const RunnableCode = CodeBlock.extend({ addAttributes: () => ({ language: { default: null }, runnable: { default: false } }) });

/** Opens the draft, with nobody's answer ready yet. */
async function open(markdown = `${FIRST}\n\n${SECOND}`) {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: [StarterKit.configure({ codeBlock: false }), RunnableCode, Bridge, ItemTalks],
    content: renderer.parse(markdown),
  });
  editor.storage.bridge.assist = { ...editor.storage.bridge.assist, unavailable: null, ask };
  release = registerSurface("editor", () => ({ editor, parse: (text: string) => renderer.parse(text).content, layout: { view: "visual" }, preview: false }) as unknown as EditorSurface);
  root = createRoot(document.createElement("div"));
  const post = () => ({ document: "", meta: { title: "", summary: "", tags: [], kind: "" } }) as never;
  const addressOf = () => "post";
  const Host = () => {
    talks = useItemTalks({ editor, renderer: renderer as never, post, slug: "post", addressOf, isFirstSave: false, notify });
    return null;
  };
  await act(async () => root!.render(<Host />));
}

beforeEach(() => {
  vi.mocked(adminAiCompose).mockImplementation(
    () => new Promise((resolve) => (answer = (markdown, said) => act(async () => resolve({ markdown, said, diagnostics: [], attempts: 1, directives: [] })))),
  );
});
afterEach(async () => {
  await act(async () => root?.unmount());
  release();
  editor.destroy();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.clearAllMocks();
});

/** The place of the block numbered `index`. */
function blockAt(index: number) {
  let from = 0;
  for (let n = 0; n < index; n += 1) from += editor.state.doc.child(n).nodeSize;
  return { mode: "replace" as const, from, to: from + editor.state.doc.child(index).nodeSize };
}
function rangeOf(words: string) {
  let from = -1;
  editor.state.doc.descendants((node, pos) => {
    const at = node.isTextblock ? node.textContent.indexOf(words) : -1;
    if (at >= 0 && from < 0) from = pos + 1 + at;
  });
  return { mode: "replace" as const, from, to: from + words.length };
}
const blocks = () => editor.state.doc.content.content.map((node) => node.textContent);
const item = () => itemTalks(editor.state).items[0];
const versions = () => item().talk.versions.map(({ markdown }) => markdown);
const lastTurn = () => item().talk.turns.at(-1)!;
const request = () => vi.mocked(adminAiCompose).mock.lastCall![0];
const run = (act_: () => void) => act(async () => act_());
const type = (at: number, text: string) => run(() => void editor.commands.insertContentAt(at, text));

describe("improving an answer", () => {
  it("asks about the version looked at, with what was said before, and leaves the post alone until one is kept", async () => {
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    await answer("The first is short.", "I cut the length.");
    await run(() => talks.go({ asked: "Say why" }));
    expect(request().selection).toBe("The first is short.");
    expect(request().instruction).toContain("Shorter");
    await answer("The first is short, to be read.");
    expect(versions()).toEqual(["The first is short.", "The first is short, to be read."]);
    expect(blocks()[0]).toBe(FIRST);

    await run(() => talks.lookAt(1));
    await run(() => talks.keep());
    expect(blocks()[0]).toBe("The first is short.");
    await run(() => talks.undo());
    expect(blocks()[0]).toBe(FIRST);
    expect(item().talk.at).toBe(1);
  });

  it("goes back to the author's own from a kept version", async () => {
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    await answer("The first is short.");
    await run(() => talks.keep());
    await run(() => talks.lookAt(0));
    await run(() => talks.keep());
    expect(blocks()[0]).toBe(FIRST);
    expect(versions()).toEqual(["The first is short."]);
  });

  it("answers a question in words and makes no version of it", async () => {
    ask.mockResolvedValue("Because the reader needs it.");
    await open();
    await run(() => talks.ask({ asked: "Why is this here?" }, blockAt(0)));
    expect(lastTurn()).toMatchObject({ state: "answered", said: "Because the reader needs it." });
    expect(versions()).toEqual([]);
  });

  it("makes no version of an answer that says the same as before", async () => {
    await open();
    await run(() => talks.ask({ asked: "Fix tone" }, blockAt(0)));
    await answer(blocks()[0]);
    expect([versions(), lastTurn().said]).toEqual([[], "I would leave it as it is. Nothing was changed."]);
  });

  it("keeps the versions when the answer is discarded, for the author to go back to", async () => {
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    await answer("The first is short.");
    await run(() => talks.discard());
    expect(blocks()[0]).toBe(FIRST);
    expect(versions()).toEqual(["The first is short."]);
    expect(item().talk.waits).toBe(false);
  });
});

describe("an answer that arrives after the draft changed", () => {
  it("adds a block where it was asked for when text was typed above", async () => {
    await open();
    const at = blockAt(1).from;
    await run(() => talks.ask({ asked: "Add a block", instruction: "Add a block." }, { mode: "insert", from: at, to: at }));
    await type(1, "Typed above. ");
    await answer("A new block.");
    await type(1, "More. ");
    await run(() => talks.keep());
    expect(blocks().slice(0, 3)).toEqual([`More. Typed above. ${FIRST}`, "A new block.", SECOND]);
  });

  it("leaves words the author changed while the model wrote as the author's own to go back to", async () => {
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    await type(rangeOf("paragraph").from, "short ");
    await answer("Opening.");
    expect(blocks()[0]).toBe("The first short paragraph is long.");
    await run(() => talks.lookAt(0));
    expect(item().talk.yours).toBe("The first short paragraph is long.");
  });

  it("writes nothing for an item that was deleted, and has its versions again after an undo", async () => {
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    const { from, to } = blockAt(0);
    await run(() => void editor.commands.deleteRange({ from, to }));
    await answer("The first is short.");
    expect(blocks()).toEqual([SECOND]);
    expect(openTalk(editor.state)).toBeNull();
    await run(() => void editor.commands.undo());
    expect(item()).toMatchObject({ gone: false, talk: { waits: true } });
    expect(versions()).toEqual(["The first is short."]);
  });
});

describe("asking about a few of the words", () => {
  it("gives the model the whole block and names the words, also when it is asked again", async () => {
    await open();
    await run(() => talks.ask(rewriteTask("Shorten"), rangeOf("paragraph")));
    expect(request().selection).toBe(FIRST);
    expect(request().instruction).toContain("“paragraph”");
    await answer("The first section is long.");
    await run(() => talks.again());
    expect(request().instruction).toContain("“paragraph”");
    expect(blocks()).toEqual([FIRST, SECOND]);
  });
});

describe("what is not offered", () => {
  it("an answer that would run script", async () => {
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    await answer("<script>x()</script>");
    expect(lastTurn()).toMatchObject({ state: "failed", said: expect.stringContaining("a `<script>` element") });
    expect(versions()).toEqual([]);
  });

  it("one of three versions that would run script, while the other two are", async () => {
    ask.mockResolvedValue(JSON.stringify(["<script>x()</script>", "One.", "Two."]));
    await open();
    await run(() => talks.ask(THREE_VERSIONS, blockAt(0)));
    expect(versions()).toEqual(["One.", "Two."]);
  });

  it("anything after Stop was pressed", async () => {
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    await run(() => talks.stop());
    await answer("The first is short.");
    expect(lastTurn().state).toBe("stopped");
    expect(versions()).toEqual([]);
  });
});

describe("code that readers can run", () => {
  const CODE = "```python run\nprint(1 + 1)\n```";
  const lines = (text: string) => JSON.stringify({ answer: "", changes: [{ words: "Say it at once", edits: [{ do: "set", line: 2, text }] }] });
  const fails = { ran: 0, problem: { kind: "fails" as const, why: "NameError: name 'two'" } };

  it("is run, and a failure goes back to the model", async () => {
    ask.mockResolvedValueOnce(lines("print(two)")).mockResolvedValueOnce(lines("print(2)"));
    vi.mocked(adminCheckProposal).mockResolvedValueOnce(fails).mockResolvedValueOnce({ ran: 1, problem: null });
    await open(CODE);
    await run(() => talks.ask({ asked: "Simplify it" }, blockAt(0)));
    expect(ask.mock.lastCall![0]).toContain("NameError");
    expect(versions()).toEqual(["```python run\nprint(2)\n```"]);
  });

  it("is not offered when no version passes, and the box says why", async () => {
    ask.mockResolvedValue(lines("print(two)"));
    vi.mocked(adminCheckProposal).mockResolvedValue(fails);
    await open(CODE);
    await run(() => talks.ask({ asked: "Simplify it" }, blockAt(0)));
    expect(versions()).toEqual([]);
    expect(lastTurn()).toMatchObject({ state: "failed", said: expect.stringContaining("did not pass when it was run") });
  });

  it("costs no run when readers cannot run it", async () => {
    ask.mockResolvedValue(lines("print(2)"));
    await open(CODE.replace(" run", ""));
    await run(() => talks.ask({ asked: "Simplify it" }, blockAt(0)));
    expect(adminCheckProposal).not.toHaveBeenCalled();
    expect(versions()).toHaveLength(1);
  });
});

describe("a talk kept with the post", () => {
  const stored = (here: string) => {
    const talk: Talk = { ...newTalk(FIRST), versions: [{ markdown: "Short.", notes: [], lost: [] }], turns: [{ id: "t", asked: "Shorter", said: "Done.", state: "answered" }], at: 1, waits: true };
    return { id: "kept", talk: { talk, here, index: 0, before: "", adds: false } };
  };

  it("is at its item again when the post is opened, though the item moved", async () => {
    vi.mocked(adminItemTalks).mockResolvedValueOnce([stored(FIRST)]);
    await open(`A new opening.\n\n${SECOND}\n\n${FIRST}`);
    expect(item()).toMatchObject({ id: "kept", from: blockAt(2).from, talk: { at: 1, waits: true } });
  });

  it("is sent a moment after it changed", async () => {
    vi.useFakeTimers();
    await open();
    await run(() => talks.ask({ asked: "Shorter" }, blockAt(0)));
    await answer("The first is short.");
    await act(async () => void vi.advanceTimersByTime(2_000));
    expect(adminKeepItemTalk).toHaveBeenLastCalledWith("post", item().id, expect.objectContaining({ here: FIRST }));
    expect(adminDropItemTalk).not.toHaveBeenCalled();
  });
});
