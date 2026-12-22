import { describe, expect, it } from "vitest";
import type { Heading } from "../api";
import { answerParts, answerReducer, takeEvents, type AnswerState } from "./answer";

const headings: Heading[] = [
  { level: 2, id: "why", text: "Why it works" },
  { level: 2, id: "cost", text: "The cost" },
];

describe("takeEvents", () => {
  it("keeps a half-received line until the rest arrives", () => {
    const first = takeEvents('{"t":"text","text":"Hel"}\n{"t":"te');
    expect(first.events).toEqual([{ t: "text", text: "Hel" }]);
    const second = takeEvents(first.rest + 'xt","text":"lo"}\n');
    expect(second.events).toEqual([{ t: "text", text: "lo" }]);
  });

  it("skips a malformed line instead of ending the answer", () => {
    expect(takeEvents('nonsense\n{"t":"done"}\n').events).toEqual([{ t: "done" }]);
  });
});

describe("answerReducer", () => {
  const waiting: AnswerState = { phase: "waiting", label: "TL;DR" };

  it("builds the answer from streamed text and finishes on done", () => {
    let state = answerReducer(waiting, { type: "event", event: { t: "text", text: "One " } });
    state = answerReducer(state, { type: "event", event: { t: "text", text: "two" } });
    state = answerReducer(state, { type: "event", event: { t: "done" } });
    expect(state).toEqual({ phase: "done", label: "TL;DR", text: "One two" });
  });

  it("keeps what arrived when the model fails part-way", () => {
    const streaming = answerReducer(waiting, { type: "event", event: { t: "text", text: "Half" } });
    const failed = answerReducer(streaming, { type: "event", event: { t: "error", message: "boom" } });
    expect(failed).toEqual({ phase: "failed", reason: "failed", message: "boom", partial: "Half" });
  });

  it("ignores late events after the reader stopped the answer", () => {
    const stopped = answerReducer(waiting, { type: "stop" });
    expect(answerReducer(stopped, { type: "event", event: { t: "text", text: "late" } })).toEqual({ phase: "idle" });
  });
});

describe("answerParts", () => {
  it("links a citation of a real section and leaves an invented one as text", () => {
    const parts = answerParts("It is fast [§ Why it works] and free [§ Imaginary].", headings);
    expect(parts).toEqual([
      { text: "It is fast " },
      { cite: "Why it works", id: "why" },
      { text: " and free [§ Imaginary]." },
    ]);
  });

  it("matches the heading regardless of case", () => {
    expect(answerParts("[§ the cost]", headings)).toEqual([{ cite: "the cost", id: "cost" }]);
  });

  it("links a post of this site and nothing outside it", () => {
    const parts = answerParts("Start with [Part 1: Tokens](/writing/tokens), then [elsewhere](https://example.com/x) or [odd](/admin/secret).", headings);
    expect(parts).toEqual([
      { text: "Start with " },
      { link: "Part 1: Tokens", href: "/writing/tokens" },
      { text: ", then [elsewhere](https://example.com/x) or [odd](/admin/secret)." },
    ]);
  });

  it("links to a section of another post", () => {
    expect(answerParts("[Pratt](/writing/pratt#binding-power)", headings)).toEqual([{ link: "Pratt", href: "/writing/pratt#binding-power" }]);
  });
});
