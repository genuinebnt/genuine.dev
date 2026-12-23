import { describe, expect, it } from "vitest";
import { draftPrompt, parseDraft } from "./workflowDraft";

const offered = {
  events: ["post.published"],
  agents: [],
  checks: [{ name: "drafts.stale", facts: ["count", "oldest_days"], args: [{ name: "days", default: 14 }], lists_items: true }],
};

describe("parseDraft", () => {
  it("reads the routine out of a fenced answer and tidies the name", () => {
    const answer = 'Here you go.\n```json\n{"name":"Stale Drafts!","description":"d","trigger":{"kind":"manual"},"steps":[{"kind":"agent","id":"step-1","agent":null,"prompt":"look"}]}\n```\nEnjoy.';
    const draft = parseDraft(answer);
    expect(draft?.name).toBe("stale-drafts");
    expect(draft?.steps).toHaveLength(1);
    expect(draft?.missed).toBe("run_once");
    expect(draft?.overlap).toBe("skip");
  });

  it("reads bare JSON and keeps only policies it knows, never limits the model chose", () => {
    const draft = parseDraft('{"name":"a","trigger":{"kind":"manual"},"steps":[{"kind":"notify","id":"n","title":"t","body":"b"}],"overlap":"everything","limits":{"cost_micros_per_run":99999999}}');
    expect(draft?.overlap).toBe("skip");
    expect(draft?.limits).toEqual({});
  });

  it("gives up on an answer with no routine in it", () => {
    expect(parseDraft("I would suggest a weekly digest.")).toBeNull();
    expect(parseDraft('{"name":"a","trigger":{"kind":"manual"},"steps":[]}')).toBeNull();
    expect(parseDraft("```json\n{not json}\n```")).toBeNull();
  });
});

describe("draftPrompt", () => {
  it("carries the owner's words and what the site offers", () => {
    const prompt = draftPrompt("  tell me about stale drafts every monday ", offered);
    expect(prompt).toContain("tell me about stale drafts every monday");
    expect(prompt).toContain("post.published");
    expect(prompt).toContain("drafts.stale: finds count, oldest_days; arguments days (default 14); lists documents");
  });

  it("gives a refused draft back with the server's reasons", () => {
    const draft = parseDraft('{"name":"a","trigger":{"kind":"manual"},"steps":[{"kind":"notify","id":"n","title":"t","body":"{{look.documents}}"}]}')!;
    const prompt = draftPrompt("Tell me about stale drafts", offered, { draft, problems: ["`{{look.documents}}` is not something a step can use"] });
    expect(prompt).toContain("- `{{look.documents}}` is not something a step can use");
    expect(prompt).toContain(JSON.stringify(draft));
  });
});
