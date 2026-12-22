import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { InlineAnswer } from "./InlineAnswer";

// The shared part draws the reply once its renderer has loaded, which a server render never waits for.
vi.mock("../ai/RichAnswer", () => ({ default: ({ text }: { text: string }) => text }));

const done = {
  id: 1,
  query: "why do lock-free queues need tags?",
  phase: "done" as const,
  text: "A freed node's address can be reused (ABA).",
  thread: "t1",
  sources: [
    { title: "Writing a lock-free queue", href: "/writing/lock-free-queue" },
    { title: "ABA problem", href: "/wiki/aba-problem" },
  ],
};

describe("the answer under the Ask row", () => {
  it("shows the answer, each source as a chip and Open in panel when a panel can take it", () => {
    const html = renderToString(createElement(InlineAnswer, { ask: done, onOpenPanel: () => undefined, onOpen: () => undefined }));
    expect(html).toContain("A freed node&#x27;s address can be reused (ABA).");
    expect(html).toContain("Writing a lock-free queue");
    expect(html).toContain("ABA problem");
    expect(html).toContain("Open in panel →");
  });

  it("leaves out Open in panel where there is no panel to open", () => {
    const html = renderToString(createElement(InlineAnswer, { ask: done, onOpenPanel: null, onOpen: () => undefined }));
    expect(html).not.toContain("Open in panel");
  });

  it("says it is answering, and says what went wrong", () => {
    const asking = renderToString(createElement(InlineAnswer, { ask: { id: 2, query: "q", phase: "asking" }, onOpenPanel: null, onOpen: () => undefined }));
    expect(asking).toContain('aria-label="Answering"');
    const failed = renderToString(
      createElement(InlineAnswer, { ask: { id: 3, query: "q", phase: "failed", error: "The assistant is off." }, onOpenPanel: null, onOpen: () => undefined }),
    );
    expect(failed).toContain("The assistant is off.");
    expect(failed).toContain('role="alert"');
  });
});
