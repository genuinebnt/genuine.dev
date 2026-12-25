import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import { copiedFunctions } from "../lint/copiedFunctions.mjs";
import genuine from "../lint/eslint-plugin.mjs";

const LONG = "{ const seen = new Set<string>(); for (const item of items) { if (seen.has(item.id)) continue; seen.add(item.id); keep(item, seen.size); } return [...seen].sort(); }";

describe("copiedFunctions", () => {
  it("finds a function written again in another file, whatever it is called and however it is laid out", () => {
    const files = [
      { name: "lib/a.ts", text: `export function unique(items: Item[]) ${LONG}` },
      { name: "lib/b.ts", text: `const first = 1;\nconst ids = (items: Item[]) => ${LONG.replaceAll("; ", ";\n  // why\n  ")};` },
    ];
    expect(copiedFunctions(files)).toEqual([{ file: "lib/b.ts", line: 2, first: "lib/a.ts:1" }]);
  });

  it("leaves short functions and ones that differ in a name alone", () => {
    const short = "const at = (x: number) => x + 1;";
    expect(copiedFunctions([{ name: "a.ts", text: short }, { name: "b.ts", text: short }])).toEqual([]);
    expect(copiedFunctions([{ name: "a.ts", text: `const f = (items: Item[]) => ${LONG}` }, { name: "b.ts", text: `const f = (items: Item[]) => ${LONG.replaceAll("keep(", "drop(")}` }])).toEqual([]);
  });
});

describe("genuine/use-plural", () => {
  const findings = (code: string) =>
    new Linter().verify(code, { languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } }, plugins: { genuine: genuine as never }, rules: { "genuine/use-plural": "error" } }).length;

  it.each(['`${n} ${n === 1 ? "post" : "posts"}`', '`Kept ${n} file${n === 1 ? "" : "s"} here`', '`${n.toLocaleString()} ${n !== 1 ? "posts" : "post"}`', '<b>{n} part{n === 1 ? "" : "s"}</b>', "`${n} ${word}${n === 1 ? '' : 's'}`"])("catches %s", (code) => {
    expect(findings(code)).toBe(1);
  });

  it.each(['n === 1 ? "is" : "are"', '`${total} ${n === 1 ? "is" : "are"} left`', "`${n} posts`"])("leaves %s alone", (code) => {
    expect(findings(code)).toBe(0);
  });
});

describe("genuine/drawn-icons", () => {
  const findings = (code: string) =>
    new Linter().verify(code, { languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } }, plugins: { genuine: genuine as never }, rules: { "genuine/drawn-icons": "error" } }).length;

  it.each(["<button> × </button>", '<button>{"⋯"}</button>', '<button>{open ? "▾" : "▸"}</button>', '<a href="/x">›</a>', "<i>✓</i>", '<span>{ok ? "✓" : "✕"}</span>'])("catches %s", (code) => {
    expect(findings(code)).toBe(1);
  });

  it.each(["<button><CloseIcon /></button>", "<button>B</button>", "<span>×</span>", "<button>Turn into ▾</button>"])("leaves %s alone", (code) => {
    expect(findings(code)).toBe(0);
  });
});

describe("genuine/one-error-line", () => {
  const findings = (code: string) =>
    new Linter().verify(code, { languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } }, plugins: { genuine: genuine as never }, rules: { "genuine/one-error-line": "error" } }).length;

  it("catches a line written by hand", () => {
    expect(findings('<p className="my-err" role="alert">{error}</p>')).toBe(1);
  });

  it("leaves the shared line and a whole card alone", () => {
    expect(findings("<ErrorNote>{error}</ErrorNote>")).toBe(0);
    expect(findings('<div className="card" role="alert"><b>It stopped</b></div>')).toBe(0);
  });
});

describe("genuine/edits-run-actions", () => {
  const findings = (code: string) =>
    new Linter().verify(code, { languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } }, plugins: { genuine: genuine as never }, rules: { "genuine/edits-run-actions": "error" } }).map(({ message }) => message);

  it.each([
    "editor.chain().focus().insertContentAt(0, blocks).run()",
    "session.editor?.chain().focus().undo().run()",
    "editor?.commands.setContent(body)",
    "editor.commands.command(({ tr }) => { tr.setNodeMarkup(pos, undefined, {}); return true; })",
    "editor.commands.command(({ tr }) => writeCode(tr, pos, node, code))",
    "editor.view.dispatch(tr)",
    "view.dispatch(view.state.tr.insertText('x', 1, 2))",
    "view.dispatch(view.state.tr.insertText('x', 1, 2).scrollIntoView())",
    "session.setField('title', words)",
    "session.dispatchLayout({ type: 'toggleLeft' })",
    "const { fields, setField } = session",
    "function Block({ node, updateAttributes }) {}",
  ])("catches %s", (code) => {
    expect(findings(code)).toHaveLength(1);
  });

  it.each([
    "editor.chain().focus().setTextSelection(4).scrollIntoView().run()",
    "editor.commands.command(({ tr }) => (tr.setSelection(Selection.near(tr.doc.resolve(4))), true))",
    "editor.view.dispatch(editor.state.tr.setSelection(selection))",
    "editor.view.dispatch(selectLine(editor.state.tr, at, axis))",
    "editor.chain().focus().rejectRewrite(id).run()",
    "runAction('editor.putIn', { markdown })",
    "const setField = useSetField(); setField('title', words)",
    "dispatch({ type: 'next' })",
  ])("leaves %s alone", (code) => {
    expect(findings(code)).toEqual([]);
  });
});
