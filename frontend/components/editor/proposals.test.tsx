// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import CodeBlock from "@tiptap/extension-code-block";
import StarterKit from "@tiptap/starter-kit";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminAiCompose, adminCheckProposal } from "../../lib/admin/client";
import { dropStaged, listStaged, stageEdit } from "../../lib/agent/staged";
import { continueWriting, requestEdit } from "./aiTasks";
import { CutCard } from "./CutCard";
import { AiSuggestion, aiSuggestion, createRewrite, lastSigns } from "./extensions/aiSuggestion";
import { refill } from "./refill";
import { useSuggest, type Suggest } from "./useSuggest";
import { useComposer, type Composer, type ComposeTarget } from "./useComposer";
import type { EditorSession } from "./useEditorSession";
import { useKeptRewrites } from "./useKeptRewrites";
import { stagedInSave, useStagedEdits } from "./useStagedEdits";

vi.mock("../../lib/agent/staged", () => ({
  listStaged: vi.fn(),
  dropStaged: vi.fn(async () => undefined),
  stageEdit: vi.fn(async (_slug: string, quote: string, replacement: string) => ({ id: "staged-again", quote, replacement, staged_at: "" })),
}));
vi.mock("../../lib/admin/client", async (original) => ({ ...(await original<object>()), adminAiCompose: vi.fn(), adminCheckProposal: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const paragraph = (text: string): JSONContent => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
/** Paragraphs separated by a blank line; enough of the site's renderer for these flows. */
const renderer = {
  parse: (markdown: string): JSONContent => ({ type: "doc", content: markdown.split("\n\n").map(paragraph) }),
  serialize: (doc: { textBetween: (from: number, to: number, separator: string) => string; content: { size: number } }) => doc.textBetween(0, doc.content.size, "\n\n"),
  render: () => ({ html: "", diagnostics: [], directives: [] }),
  accessIssues: () => [],
  proposalProblems: (markdown: string): string[] => (markdown.includes("<script") ? ["a `<script>` element"] : []),
};

const FIRST = "The first paragraph is long.";
const SECOND = "The second paragraph stays.";

let editor: Editor;
let root: Root | null = null;

beforeEach(() => {
  vi.mocked(dropStaged).mockClear();
  editor = new Editor({ element: document.createElement("div"), extensions: [StarterKit, AiSuggestion], content: renderer.parse(`${FIRST}\n\n${SECOND}`) });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  editor.destroy();
});

async function mount(Component: () => null) {
  root = createRoot(document.createElement("div"));
  await act(async () => root!.render(<Component />));
}

const session = (answer: string) =>
  ({ editor, renderer, initial: { slug: "post" }, markdown: () => editor.state.doc.textContent, notify: vi.fn(), ask: async () => answer }) as unknown as EditorSession;

/** A key as the browser delivers it to the editor; `Mod` is Control where the test runs. */
function press(shortcut: string) {
  const parts = shortcut.split("-");
  const key = parts.pop()!;
  const event = new KeyboardEvent("keydown", { key, ctrlKey: parts.includes("Mod"), shiftKey: parts.includes("Shift"), cancelable: true });
  editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, event) || undefined);
}

/** The range of the words `words` in the draft. */
function rangeOf(words: string): { from: number; to: number } {
  let found: { from: number; to: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    const at = node.isTextblock ? node.textContent.indexOf(words) : -1;
    if (at >= 0) found ??= { from: pos + 1 + at, to: pos + 1 + at + words.length };
    return true;
  });
  if (!found) throw new Error(`not in the draft: ${words}`);
  return found;
}

const propose = (words: string, to: string) =>
  editor.commands.putRewrites([createRewrite(editor.state.doc, { ...rangeOf(words), content: [{ type: "text", text: to }], kind: "Shorten" })]);

describe("a proposal waiting while the whole draft is replaced", () => {
  it.each([
    ["select all and delete", () => editor.chain().selectAll().deleteSelection().run()],
    ["select all and type", () => editor.chain().selectAll().insertContent("x").run()],
    ["a refill from the Markdown view", () => editor.commands.setContent(renderer.parse("Something else."))],
  ])("survives %s", (_, replace) => {
    propose(FIRST, "The first is long.");
    expect(replace).not.toThrow();
    expect(aiSuggestion(editor.state).rewrites).toEqual([]);
  });

  it("stays with its words through a trip to the Markdown view that changed another block", () => {
    propose(SECOND, "The second stays.");
    editor.view.dispatch(refill(editor.state, renderer.parse(`A new opening.\n\n${SECOND}`)));
    const [rewrite] = aiSuggestion(editor.state).rewrites;
    expect(editor.state.doc.textBetween(rewrite.from, rewrite.to)).toBe(SECOND);
    expect(rewrite.stale).toBe(false);
  });
});

describe("rewriting code that readers can run", () => {
  const Runnable = CodeBlock.extend({ addAttributes: () => ({ language: { default: null }, runnable: { default: false } }) });
  const running = { ...renderer, render: () => ({ html: ' data-run="0"', diagnostics: [], directives: [] }) };
  const open = (runnable: boolean) => {
    editor.destroy();
    editor = new Editor({
      element: document.createElement("div"),
      extensions: [StarterKit.configure({ codeBlock: false }), Runnable, AiSuggestion],
      content: { type: "doc", content: [{ type: "codeBlock", attrs: { language: "python", runnable }, content: [{ type: "text", text: "print(1 + 1)" }] }] },
    });
  };
  const simplify = async (...answers: string[]) => {
    const ask = vi.fn(async () => answers.shift() ?? "");
    const now = { ...session(""), ask, renderer: running } as unknown as EditorSession;
    await requestEdit(now, { kind: "Simplify", instruction: "Simplify it." }, 1, 1 + "print(1 + 1)".length);
    return { ask, notify: vi.mocked(now.notify) };
  };
  const fails = { ran: 0, problem: { kind: "fails" as const, why: "NameError: name 'two'" } };

  it("runs the new version, hands a failure back to the model and shows the one that passes", async () => {
    open(true);
    vi.mocked(adminCheckProposal).mockResolvedValueOnce(fails).mockResolvedValueOnce({ ran: 1, problem: null });
    const { ask } = await simplify("print(two)", "print(2)");
    expect(ask).toHaveBeenLastCalledWith(expect.stringContaining("NameError"), expect.anything(), expect.anything(), expect.anything());
    const [rewrite] = aiSuggestion(editor.state).rewrites;
    expect(rewrite.content).toEqual([{ type: "text", text: "print(2)" }]);
  });

  it("shows nothing when no version passes, and says why", async () => {
    open(true);
    vi.mocked(adminCheckProposal).mockResolvedValue(fails);
    const { notify } = await simplify("print(two)", "print(three)", "print(four)");
    expect(aiSuggestion(editor.state).rewrites).toEqual([]);
    expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({ detail: expect.stringContaining("did not pass in the sandbox") }));
  });

  it("costs no run when readers cannot run the block", async () => {
    open(false);
    vi.mocked(adminCheckProposal).mockClear();
    await simplify("print(2)");
    expect(adminCheckProposal).not.toHaveBeenCalled();
    expect(aiSuggestion(editor.state).rewrites).toHaveLength(1);
  });
});

describe("a reload with suggestions waiting", () => {
  const reload = async (content: string) => {
    await act(async () => root?.unmount());
    root = null;
    editor.destroy();
    editor = new Editor({ element: document.createElement("div"), extensions: [StarterKit, AiSuggestion], content: renderer.parse(content) });
  };
  const openDraft = () =>
    mount(() => {
      useKeptRewrites(held);
      return null;
    });
  let held: EditorSession;
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
    held = session("");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("puts each back on its words, also when they moved, and still marks one the author had edited", async () => {
    await openDraft();
    propose(FIRST, "The first is short.");
    propose(SECOND, "The second stays.");
    editor.commands.insertContentAt(rangeOf(SECOND).to, " Mine.");
    await reload(`A new opening.\n\n${FIRST}\n\n${SECOND} Mine.`);
    held = session("");
    await openDraft();
    const [first, second] = aiSuggestion(editor.state).rewrites;
    expect([first.text, first.stale, editor.state.doc.textBetween(first.from, first.to)]).toEqual(["The first is short.", false, FIRST]);
    expect([second.text, second.stale]).toEqual(["The second stays.", true]);
  });

  it("does not bring back one that was accepted, turned down, or whose words are gone", async () => {
    await openDraft();
    propose(FIRST, "The first is short.");
    propose(SECOND, "The second stays.");
    editor.commands.rejectRewrite(aiSuggestion(editor.state).rewrites[0].id);
    await reload(FIRST);
    held = session("");
    await openDraft();
    expect(aiSuggestion(editor.state).rewrites).toEqual([]);
  });
});

describe("edits the assistant staged for a live post", () => {
  const openPost = async () => {
    vi.mocked(listStaged).mockResolvedValue([{ id: "staged-1", quote: FIRST, replacement: "The first is long.", staged_at: "" }]);
    await mount(() => {
      useStagedEdits(session(""));
      return null;
    });
    expect(aiSuggestion(editor.state).rewrites).toHaveLength(1);
  };

  it("stay staged, and on screen, when another paragraph is shortened", async () => {
    await openPost();
    await act(async () => requestEdit(session("Second stays."), { kind: "Shorten", instruction: "Shorten." }, rangeOf(SECOND).from, rangeOf(SECOND).to));
    expect(aiSuggestion(editor.state).rewrites.map((rewrite) => rewrite.kind)).toEqual(["Assistant", "Shorten"]);
    expect(dropStaged).not.toHaveBeenCalled();
  });

  it("stay staged when the assistant continues a paragraph", async () => {
    await openPost();
    editor.commands.setTextSelection(rangeOf(SECOND).to);
    await act(async () => continueWriting(session("And more.")));
    expect(dropStaged).not.toHaveBeenCalled();
  });

  it("are dropped at once when rejected", async () => {
    await openPost();
    await act(async () => {
      editor.commands.rejectRewrite(aiSuggestion(editor.state).rewrites[0].id);
    });
    expect(dropStaged).toHaveBeenCalledWith("post", "staged-1");
  });

  const pressAndSettle = (key: string) => act(async () => press(key));
  const onScreen = () => aiSuggestion(editor.state).rewrites.map((rewrite) => rewrite.kind);
  const apply = () =>
    act(async () => {
      editor.commands.acceptRewrite(aiSuggestion(editor.state).rewrites[0].id);
    });
  const save = () => act(async () => stagedInSave(editor, renderer as never, null)());

  it("come back, on the server too, when the rejection is undone", async () => {
    await openPost();
    await pressAndSettle("Escape");
    await pressAndSettle("Mod-z");
    expect(onScreen()).toEqual(["Assistant"]);
    expect(stageEdit).toHaveBeenCalledWith("post", FIRST, "The first is long.");

    await apply();
    await save();
    expect(dropStaged).toHaveBeenLastCalledWith("post", "staged-again");
  });

  it("are dropped once applied and saved", async () => {
    await openPost();
    await apply();
    expect(dropStaged).not.toHaveBeenCalled();
    await save();
    expect(dropStaged).toHaveBeenCalledWith("post", "staged-1");
  });

  it("stay staged when the apply is undone before the save", async () => {
    await openPost();
    await apply();
    await pressAndSettle("Mod-z");
    await save();
    expect(dropStaged).not.toHaveBeenCalled();
  });

  it("stay staged when the save fails", async () => {
    await openPost();
    await apply();
    await act(async () => void stagedInSave(editor, renderer as never, null));
    expect(dropStaged).not.toHaveBeenCalled();
  });

  it("stay staged when the Markdown view takes the applied words out again before saving", async () => {
    await openPost();
    await apply();
    await act(async () => stagedInSave(editor, renderer as never, `${FIRST}\n\n${SECOND}`)());
    expect(dropStaged).not.toHaveBeenCalled();
  });
});

describe("continuing at the cursor", () => {
  /** A session whose `ask` is answered by hand, so the author can act while the model writes. */
  const slow = () => {
    let answer: (text: string) => void = () => undefined;
    const ask = vi.fn((..._: Parameters<EditorSession["ask"]>) => new Promise<string>((resolve) => (answer = resolve)));
    return { session: { ...session(""), ask } as unknown as EditorSession, ask, answer: (text: string) => answer(text) };
  };
  const textNow = () => editor.state.doc.textBetween(0, editor.state.doc.content.size, "|");

  it("sends the words on both sides and puts the answer between them", async () => {
    editor.commands.setTextSelection(rangeOf(FIRST).from + "The first".length);
    const { session: open, ask, answer } = slow();
    const running = continueWriting(open);
    const [, material, around] = ask.mock.calls[0];
    expect(material).toBe("");
    expect(around).toEqual({ before: "The first", after: `paragraph is long.\n\n${SECOND}` });
    answer("and the only");
    await running;
    press("Tab");
    expect(textNow()).toBe(`The first and the only paragraph is long.|${SECOND}`);
  });

  it("still lands where it was asked for after the author clicks elsewhere", async () => {
    editor.commands.setTextSelection(rangeOf(FIRST).to);
    const { session: open, answer } = slow();
    const running = continueWriting(open);
    editor.commands.setTextSelection(rangeOf(SECOND).from);
    answer("And more.");
    await running;
    press("Tab");
    expect(textNow()).toBe(`${FIRST} And more.|${SECOND}`);
  });

  it("shows that it is writing, and Esc stops it", async () => {
    editor.commands.setTextSelection(rangeOf(FIRST).to);
    const { session: open, ask, answer } = slow();
    const running = continueWriting(open);
    expect(lastSigns(editor.state).map((sign) => sign.label)).toEqual(["Continue writing"]);
    press("Escape");
    expect(ask.mock.calls[0][3]?.aborted).toBe(true);
    answer("Too late.");
    await running;
    expect(aiSuggestion(editor.state).ghost).toBeNull();
    expect(lastSigns(editor.state)).toEqual([]);
  });

  it("has the assistant write the opening of an empty draft, in the AI tab where its Allow card shows", async () => {
    editor.commands.setContent(renderer.parse(""));
    const sendChat = vi.fn(async () => undefined);
    const dispatchLayout = vi.fn();
    const { session: open, ask } = slow();
    await continueWriting({ ...open, sendChat, dispatchLayout } as unknown as EditorSession);
    expect(sendChat).toHaveBeenCalledWith(expect.stringContaining("This draft is empty"), "Write the opening");
    expect(dispatchLayout).toHaveBeenCalledWith({ type: "openRight", tab: "ai" });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("waiting suggestions", () => {
  const kinds = () => aiSuggestion(editor.state).rewrites.map((rewrite) => rewrite.text);
  const rewrite = (words: string, answer: string) => requestEdit(session(answer), { kind: "Shorten", instruction: "Shorten." }, rangeOf(words).from, rangeOf(words).to);
  const both = () => {
    propose(FIRST, "One.");
    propose(SECOND, "Two.");
  };

  it("all stay when a second rewrite is asked for", async () => {
    await rewrite(FIRST, "One.");
    await rewrite(SECOND, "Two.");
    expect(kinds()).toEqual(["One.", "Two."]);
  });

  it("all stay when the assistant continues a paragraph, and Esc then takes only the grey text", async () => {
    both();
    editor.commands.setTextSelection(rangeOf(SECOND).to);
    await continueWriting(session("And more."));
    expect(aiSuggestion(editor.state).ghost).not.toBeNull();
    press("Escape");
    expect(aiSuggestion(editor.state).ghost).toBeNull();
    expect(kinds()).toEqual(["One.", "Two."]);
  });

  it("all stay through the Markdown view and back", () => {
    both();
    editor.view.dispatch(refill(editor.state, renderer.parse(renderer.serialize(editor.state.doc))));
    expect(kinds()).toEqual(["One.", "Two."]);
  });

  it("come back with ⌘Z after Esc rejected the one under the cursor", () => {
    both();
    editor.commands.setTextSelection(rangeOf("second").from);
    press("Escape");
    expect(kinds()).toEqual(["One."]);
    press("Mod-z");
    expect(kinds()).toEqual(["One.", "Two."]);
    expect(editor.getText()).toContain(SECOND);
  });

  it("all come back with one ⌘Z after Esc elsewhere rejected them all, and ⌘⇧Z rejects again", () => {
    editor.commands.insertContent({ type: "paragraph", content: [{ type: "text", text: "Third." }] });
    both();
    editor.commands.setTextSelection(rangeOf("Third.").from);
    press("Escape");
    expect(kinds()).toEqual([]);
    press("Mod-z");
    expect(kinds()).toEqual(["One.", "Two."]);
    press("Shift-Mod-z");
    expect(kinds()).toEqual([]);
  });

  it("come back after later typing is undone first, and can be restored by id", () => {
    both();
    const [first, second] = aiSuggestion(editor.state).rewrites;
    editor.commands.rejectRewrite(first.id);
    editor.commands.rejectRewrite(second.id);
    editor.commands.insertContentAt(1, "Typed. ");
    editor.commands.restoreRewrite(second.id);
    expect(kinds()).toEqual(["Two."]);
    press("Mod-z"); // the restore
    press("Mod-z"); // the typing
    press("Mod-z"); // the second reject
    press("Mod-z"); // the first reject
    expect(aiSuggestion(editor.state).rewrites.map((one) => [one.text, one.stale])).toEqual([["One.", false], ["Two.", false]]);
  });

  it.each([
    ["in the middle", () => rangeOf("paragraph is").from, "The first ", true],
    ["at the end", () => rangeOf(FIRST).to, FIRST, false],
    ["at the start", () => rangeOf(FIRST).from, FIRST, false],
  ])("stays on the half with the words when Enter splits its paragraph %s", (_, at, words, stale) => {
    propose(FIRST, "One.");
    editor.commands.setTextSelection(at());
    press("Enter");
    const [waiting] = aiSuggestion(editor.state).rewrites;
    expect(editor.state.doc.textBetween(waiting.from, waiting.to)).toBe(words);
    expect(waiting.stale).toBe(stale);
  });

  it.each([
    ["⌘Z", () => press("Mod-z")],
    ["Backspace", () => editor.commands.joinBackward()],
  ])("covers the whole paragraph again when %s undoes the split", (_, join) => {
    propose(FIRST, "One.");
    editor.commands.setTextSelection(rangeOf("paragraph is").from);
    press("Enter");
    join();
    const [waiting] = aiSuggestion(editor.state).rewrites;
    expect(editor.state.doc.textBetween(waiting.from, waiting.to)).toBe(FIRST);
    expect(waiting.stale).toBe(false);
  });
});

describe("Cut to N", () => {
  it("keeps every diff when a held cut is dropped anyway", async () => {
    const long = (topic: string, extra = "") => `${topic} ${"padding words that say very little here ".repeat(8)}${extra}`.trim();
    editor.commands.setContent(renderer.parse([long("Alpha"), long("Beta"), long("Gamma", "in 42 ms")].join("\n\n")));
    const ask = vi.fn(async () => JSON.stringify(["Alpha.", "Beta.", "Gamma."].map((text, index) => ({ id: `b${index + 1}`, text }))));
    const element = document.body.appendChild(document.createElement("div"));
    root = createRoot(element);
    await act(async () => root!.render(<CutCard session={{ editor, renderer, ask, aiModel: "model", aiFailed: vi.fn() } as unknown as EditorSession} />));
    const click = (label: string) => act(async () => [...element.querySelectorAll("button")].find((button) => button.textContent === label)!.click());
    const amount = element.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(amount, "80");
      amount.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await click("Propose cuts");
    const shown = aiSuggestion(editor.state).rewrites.length;
    await click("Drop anyway");

    expect(shown).toBe(2);
    expect(aiSuggestion(editor.state).rewrites).toHaveLength(3);
    element.remove();
  });
});

describe("a composed block whose answer arrives after the draft changed", () => {
  let composer: Composer;
  let answer: (markdown: string) => void;

  const ask = async (target: () => ComposeTarget) => {
    vi.mocked(adminAiCompose).mockImplementation(
      () => new Promise((resolve) => (answer = (markdown) => resolve({ markdown, diagnostics: [], attempts: 1, directives: [] }))),
    );
    const deps = { editor, renderer: renderer as never, fields: () => ({ title: "", summary: "", tags: "", kind: "", seriesName: "" }) as never, markdown: () => "", notify: () => {}, aiFailed: () => {} };
    await mount(() => {
      composer = useComposer(deps);
      return null;
    });
    await act(async () => void composer.run("add a block", target()));
  };
  const blocks = () => editor.state.doc.content.content.map((node) => node.textContent);
  /** The boundary after the first paragraph. */
  const afterFirst = () => editor.state.doc.child(0).nodeSize;

  it("lands where it was asked for when text was typed above while the model wrote", async () => {
    await ask(() => ({ mode: "insert", from: afterFirst(), to: afterFirst() }));
    await act(async () => void editor.commands.insertContentAt(1, "Typed above. "));
    await act(async () => answer("A new block."));
    await act(async () => composer.accept());
    expect(blocks().slice(0, 3)).toEqual([`Typed above. ${FIRST}`, "A new block.", SECOND]);
  });

  it("lands where it was asked for when text was typed above after the answer", async () => {
    await ask(() => ({ mode: "insert", from: afterFirst(), to: afterFirst() }));
    await act(async () => answer("A new block."));
    await act(async () => void editor.commands.insertContentAt(1, "Typed above. "));
    await act(async () => composer.accept());
    expect(blocks().slice(0, 3)).toEqual([`Typed above. ${FIRST}`, "A new block.", SECOND]);
  });

  it("is never offered when it would run script", async () => {
    await ask(() => ({ mode: "insert", from: afterFirst(), to: afterFirst() }));
    await act(async () => answer("<script>x()</script>"));
    expect(composer.state).toMatchObject({ phase: "failed", message: expect.stringContaining("a `<script>` element") });
  });

  it("is not written over words that changed while the model wrote", async () => {
    await ask(() => ({ mode: "replace", ...rangeOf("first paragraph") }));
    await act(async () => void editor.commands.insertContentAt(rangeOf("paragraph").from, "short "));
    await act(async () => answer("opening"));
    await act(async () => composer.accept());
    expect(composer.state).toMatchObject({ phase: "ready", stale: true });
    expect(blocks()[0]).toBe("The first short paragraph is long.");
  });

  it("replaces the whole block it was shown when only a few of its words were selected", async () => {
    await ask(() => ({ mode: "replace", ...rangeOf("paragraph") }));
    const request = vi.mocked(adminAiCompose).mock.lastCall![0];
    await act(async () => answer("The first section is long."));
    await act(async () => composer.accept());
    expect(request.selection).toBe(FIRST);
    expect(request.instruction).toContain("“paragraph”");
    expect(blocks()).toEqual(["The first section is long.", SECOND]);
  });

  it("still knows which words were selected when it is asked again", async () => {
    await ask(() => ({ mode: "replace", ...rangeOf("paragraph") }));
    await act(async () => answer("The first section is long."));
    await act(async () => void composer.retry("shorter"));
    expect(vi.mocked(adminAiCompose).mock.lastCall![0].instruction).toContain("“paragraph”");
  });
});

describe("three versions of a selection", () => {
  let suggest: Suggest;
  const ask = vi.fn<(instruction: string, text: string) => Promise<string>>();
  const notify = vi.fn();

  const open = async (range: { from: number; to: number }, versions: string[]) => {
    ask.mockReset().mockResolvedValue(JSON.stringify(versions));
    await mount(() => {
      suggest = useSuggest({ editor, renderer: renderer as never, ask, aiFailed: () => {}, notify });
      return null;
    });
    await act(async () => void (await suggest.run(range)));
  };

  it("replaces the same words after text was typed above them", async () => {
    await open(rangeOf("first paragraph"), ["opening", "start"]);
    await act(async () => void editor.commands.insertContentAt(1, "Above. "));
    await act(async () => suggest.use());
    expect(editor.state.doc.child(0).textContent).toBe("Above. The opening is long.");
  });

  it("asks again about the same words after the text above them was deleted", async () => {
    await open(rangeOf("second"), ["next", "other"]);
    await act(async () => void editor.commands.deleteRange({ from: 0, to: editor.state.doc.child(0).nodeSize }));
    await act(async () => suggest.tweak("shorter"));
    expect(ask.mock.lastCall![1]).toBe("second");
  });

  it("keeps the spaces at the ends of the selection", async () => {
    await open(rangeOf(" first "), ["opening", "start"]);
    await act(async () => suggest.use());
    expect(editor.state.doc.child(0).textContent).toBe("The opening paragraph is long.");
  });

  it("offers no version that would take the unselected words with it", async () => {
    await open(rangeOf("first"), ["one\n\ntwo", "opening", "start"]);
    expect(suggest.state).toMatchObject({ phase: "ready", versions: ["opening", "start"] });
  });

  it("offers no version that would run script", async () => {
    await open(rangeOf("first"), ["<script>x()</script>", "opening"]);
    expect(suggest.state).toMatchObject({ phase: "failed" });
  });

  it("is not written over words that changed since", async () => {
    await open(rangeOf("first paragraph"), ["opening", "start"]);
    await act(async () => void editor.commands.insertContentAt(rangeOf("paragraph").from, "short "));
    await act(async () => suggest.use());
    expect(suggest.state).toMatchObject({ phase: "ready", stale: true });
  });
});
