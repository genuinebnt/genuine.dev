// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { NeedsYouJob } from "./jobs";
import { answerWaiting, useJobs } from "./jobsStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const asked = (over: Partial<NeedsYouJob>): NeedsYouJob => ({ run: "r1", call: "c1", tool: "docs.replace_text", args: { slug: "wal" }, asked_at: "2026-12-22T10:00:00Z", thread: null, ...over });

let listed: NeedsYouJob[];
let answers: { url: string; status: number }[];
let status = 204;
let host: HTMLElement;
let root: Root;

function Probe() {
  return useJobs().jobs.needs_you.map((job) => job.call).join(" ");
}
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));

beforeEach(async () => {
  answers = [];
  status = 204;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return new Response(JSON.stringify({ running: [], needs_you: listed, recent: [] }));
    answers.push({ url: url.replace(/^.*\/api\/admin\/agent/, ""), status });
    return status === 204 ? new Response(null, { status }) : new Response(JSON.stringify({ error: "no" }), { status });
  });
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
const open = async (jobs: NeedsYouJob[]) => {
  listed = jobs;
  act(() => root.render(createElement(Probe)));
  await settle();
};

it("answers a stored proposal at the proposals route, not at a run that never asked it", async () => {
  const job = asked({ run: "p1", call: "proposal:p1", proposal: { id: "p1", source: "publishing" } });
  await open([job]);
  await act(() => answerWaiting(job, true));
  expect(answers).toEqual([{ url: "/proposals/p1/accept", status: 204 }]);
});

it("does not ask again about an answered change when the server's list is older than the answer", async () => {
  const job = asked({ call: "answered-once" });
  await open([job, asked({ call: "still-waiting" })]);
  await act(() => answerWaiting(job, true));
  await settle();
  expect(listed).toHaveLength(2);
  expect(host.textContent).toBe("still-waiting");
});

it("asks again when the server refused the answer for a reason of its own", async () => {
  const job = asked({ call: "refused" });
  await open([job]);
  status = 400;
  await act(() => expect(answerWaiting(job, true)).rejects.toThrow("no"));
  await settle();
  expect(host.textContent).toBe("refused");
});
