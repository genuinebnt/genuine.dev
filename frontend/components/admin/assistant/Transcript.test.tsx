// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { emptyView } from "../../../lib/agent/reducer";
import type { ComposerHandle } from "./Composer";
import Transcript from "./Transcript";
import type { Turn } from "./useAssistant";

vi.mock("../../../lib/editor/renderWasm", () => ({
  loadRenderer: () => new Promise(() => {}),
  rendererIfLoaded: () => ({ render: (text: string) => ({ html: `<p>${text}</p>` }) }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const handlers = { onStop: vi.fn(), onResume: vi.fn(), onRetry: vi.fn(), onDecide: vi.fn(), onTryAgain: vi.fn() };

describe("Transcript", () => {
  it("shows what the owner asked, the answer, and an Allow card for a change the run proposes", () => {
    const turns: Turn[] = [
      { id: 1, role: "me", text: "Add alt text to the diagram", at: 0 },
      {
        id: 2,
        role: "bot",
        at: 0,
        prompt: "Add alt text to the diagram",
        view: {
          ...emptyView,
          status: "done",
          text: "I can describe it.",
          pending: [{ kind: "owner", call: { id: "c1", tool: "docs.set_metadata", args: { slug: "wal", alt_text: [{ src: "/u/a.png", alt: "A queue" }] } } }],
        },
      },
    ];
    const html = renderToStaticMarkup(<Transcript turns={turns} {...handlers} />);
    expect(html).toContain("Add alt text to the diagram");
    expect(html).toContain("I can describe it.");
    expect(html).toContain("Save the change");
    expect(html).toContain("Alt text for 1 image");
  });

  it("offers the selection's follow-ups under the last answer only", () => {
    const done = (id: number): Turn => ({ id, role: "bot", at: 0, prompt: "q", view: { ...emptyView, status: "done", text: `answer ${id}` } });
    const html = renderToStaticMarkup(<Transcript turns={[done(1), done(2)]} {...handlers} aboutSelection={{ fix: vi.fn(), source: vi.fn() }} />);
    expect(html.match(/Find a source/g)).toHaveLength(1);
  });

  it("says what a run is doing while it has said nothing, instead of an empty bubble", () => {
    const turns: Turn[] = [{ id: 1, role: "bot", at: Date.now(), prompt: "q", view: { ...emptyView, status: "streaming" } }];
    const html = renderToStaticMarkup(<Transcript turns={turns} {...handlers} />);
    expect(html).toContain("Waiting for the model");
    expect(html).toContain('role="status"');
  });

  it("folds the problem of an answer that was cut off once a later message is answered", () => {
    const failed: Turn = { id: 1, role: "bot", at: 0, prompt: "q", view: { ...emptyView, runId: "r1", status: "failed", text: "Half an", problem: { id: "model_stalled" } } };
    const answered: Turn = { id: 2, role: "bot", at: 1, prompt: "q", view: { ...emptyView, runId: "r2", status: "done", text: "Whole." } };

    expect(renderToStaticMarkup(<Transcript turns={[failed]} {...handlers} />)).toContain("The model stopped answering partway");

    const after = renderToStaticMarkup(<Transcript turns={[failed, answered]} {...handlers} />);
    expect(after).not.toContain("The model stopped answering partway");
    expect(after).toContain("This answer was not finished");
  });

  it("keeps a place for each block asked for until it is made, and asks for one again as another kind", async () => {
    const prompt = "Show the latency as a /chart and the vote as a /sequence";
    const chart = { id: "c1", tool: "docs.insert_block", args: { slug: "raft", after: "The write path", directive: "chart", body: "Before | 410" } };
    const composer = createRef<ComposerHandle>();
    const order: string[] = [];
    composer.current = { say: vi.fn(async (text: string) => void order.push(text)) } as unknown as ComposerHandle;
    const onDecide = vi.fn(async (_turn: number, call: string, approve: boolean) => (order.push(`${call} ${approve}`), true));
    const at = (view: Partial<typeof emptyView>): Turn[] => [{ id: 1, role: "bot", at: 0, prompt, view: { ...emptyView, status: "streaming", runId: "r1", ...view } }];
    const box = document.createElement("div");
    const root = createRoot(box);
    const show = (view: Partial<typeof emptyView>) => act(async () => root.render(<Transcript turns={at(view)} {...handlers} onDecide={onDecide} composer={composer} />));
    const says = () => [...box.querySelectorAll(".ag-place")].map((place) => place.querySelector(".h small")?.textContent);

    await show({});
    expect(says()).toEqual(["drawing", "drawing"]);

    await show({ pending: [{ kind: "owner", call: chart }] });
    expect(says()).toEqual(["from your words, for “raft”", "comes next"]);
    expect(box.querySelector(".ag-place .go")?.textContent).toBe("Insert after “The write path”");

    await act(async () => box.querySelector<HTMLButtonElement>('[aria-label="Make it a Table"]')!.click());
    expect(order).toEqual(["Make the chart after “The write path” a /table instead, in the same place", "c1 false"]);
    await act(async () => root.unmount());
  });
});
