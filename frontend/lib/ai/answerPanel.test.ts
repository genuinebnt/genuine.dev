// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeAnswer, isAnswerOpen, openAnswer, publishAnswer, withdrawAnswer, type PanelSession } from "./answerPanel";

function session(id: string, text = "an answer"): PanelSession {
  return {
    id,
    about: "Ask this post",
    question: "Why?",
    answer: { phase: "done", label: "Answer", text },
    headings: [],
    links: "site",
    tone: "acc",
    follow: vi.fn(),
    stop: vi.fn(),
  };
}

afterEach(() => {
  closeAnswer();
  withdrawAnswer("a");
  withdrawAnswer("b");
});

describe("the answer panel", () => {
  it("never opens by itself when a card publishes", () => {
    publishAnswer(session("a"));
    expect(isAnswerOpen("a")).toBe(false);
  });

  it("opens on the card asked for and hands focus back to its Open button on close", () => {
    const button = document.createElement("button");
    document.body.append(button);
    publishAnswer(session("a"));
    openAnswer("a", button);
    expect(isAnswerOpen("a")).toBe(true);
    closeAnswer();
    expect(isAnswerOpen("a")).toBe(false);
    expect(document.activeElement).toBe(button);
    button.remove();
  });

  it("ignores a request to open a card that has published nothing", () => {
    openAnswer("b", null);
    expect(isAnswerOpen("b")).toBe(false);
  });

  it("closes when the open card goes away", () => {
    publishAnswer(session("a"));
    openAnswer("a", null);
    withdrawAnswer("a");
    expect(isAnswerOpen("a")).toBe(false);
  });
});
