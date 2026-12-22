import { describe, expect, it } from "vitest";
import { compose, composingCall, partialStrings, type Composing } from "./composing";
import { emptyView, reduce, type RunView } from "./reducer";
import type { Frame } from "./wire";

const piece = (json: string, first = false, call = 0): Extract<Frame, { t: "composing" }> => ({ t: "composing", tool: "docs.replace_text", call, json, first });
const read = (composing: Composing) => partialStrings(composing.calls[0].json);

describe("the strings of a call that is still being written", () => {
  it("only ever grow, whatever the pieces are cut into", () => {
    const whole = JSON.stringify({ slug: "a", nested: { quote: "not this" }, list: ["nor this", 1], quote: 'It "said"\nno \\ é', replacement: "Now yes" });
    let before = "";
    for (let end = 1; end <= whole.length; end += 1) {
      const { quote } = partialStrings(whole.slice(0, end));
      const text = quote?.text ?? "";
      expect(text.startsWith(before)).toBe(true);
      before = text;
    }
    expect(partialStrings(whole)).toEqual({ slug: { text: "a", whole: true }, quote: { text: 'It "said"\nno \\ é', whole: true }, replacement: { text: "Now yes", whole: true } });
  });

  it("leaves half an escape for the next piece", () => {
    expect(partialStrings('{"quote":"caf\\u00e')).toEqual({ quote: { text: "caf", whole: false } });
    expect(partialStrings('{"quote":"a\\')).toEqual({ quote: { text: "a", whole: false } });
  });
});

describe("the calls of one answer", () => {
  it("start again when the answer is asked for a second time", () => {
    const first = compose(compose(undefined, piece('{"quote":"old', true)), piece(' words"'));
    expect(read(first).quote).toEqual({ text: "old words", whole: true });
    expect(read(compose(first, piece('{"quo', true)))).toEqual({});
  });

  it("are a new answer once the run went on after them", () => {
    const steps: Frame[] = [piece('{"slug":"a"', true), { t: "effect", effect: { effect: "run_tool", call: { id: "c1", tool: "docs.replace_text", args: {} }, site: "server" } }, piece('{"slug":"b"', true)];
    const views = steps.reduce<RunView[]>((all, frame) => [...all, reduce(all.at(-1)!, frame)], [{ ...emptyView, status: "streaming" }]).slice(1);
    expect(views.map((view) => [view.composing?.answer, view.composing?.open])).toEqual([[1, true], [1, false], [2, true]]);
  });

  it("name the work and count the words of what is being written", () => {
    const composing = compose(undefined, piece('{"slug":"queues","quote":"one two","replacement":"three four fi', true));
    expect(composingCall(composing)).toEqual({ call: { id: "composing", tool: "docs.replace_text", args: { slug: "queues", quote: "one two" } }, words: 3 });
  });
});
