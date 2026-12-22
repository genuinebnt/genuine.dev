// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminEvent } from "../admin/adminSocket";

let send: (event: AdminEvent) => void = () => undefined;
const disconnect = vi.fn();
vi.mock("../admin/adminSocket", () => ({
  connectAdminEvents: (listener: { onEvent: (event: AdminEvent) => void }) => {
    send = listener.onEvent;
    return disconnect;
  },
}));

const { justChanged, onSiteChange, TOOL_TOPICS } = await import("./changes");

const changed = (tool: string, id: string): AdminEvent => ({ type: "changed", tool, kind: "x", id });
let hidden = false;
Object.defineProperty(document, "hidden", { get: () => hidden });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  hidden = false;
  vi.runAllTimers();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("a page that listens for the assistant's changes", () => {
  it("reads once for the many changes of one run, and only for what it shows", () => {
    const run = vi.fn();
    const stop = onSiteChange(["series"], run);
    send(changed("series.create", "queues"));
    send(changed("series.set_parts", "queues"));
    send(changed("glossary.add", "term"));
    vi.advanceTimersByTime(300);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0].map((change: { id: string }) => change.id)).toEqual(["queues", "queues"]);
    stop();
    expect(disconnect).toHaveBeenCalled();
  });

  it("waits until a hidden tab is looked at again", () => {
    const run = vi.fn();
    const stop = onSiteChange(["glossary"], run);
    hidden = true;
    send(changed("glossary.add", "term"));
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(300);
    expect(run).toHaveBeenCalledTimes(1);
    stop();
  });

  it("reads everything it shows after events may have been missed, or for a tool it does not know", () => {
    const run = vi.fn();
    const stop = onSiteChange(["media"], run);
    send({ type: "resync" });
    vi.advanceTimersByTime(300);
    send(changed("something.new", "x"));
    vi.advanceTimersByTime(300);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
  });

  it("marks what changed for a few seconds", () => {
    const stop = onSiteChange(["series"], () => undefined);
    send(changed("series.create", "queues"));
    vi.advanceTimersByTime(300);
    expect(justChanged("queues")).toBe(true);
    expect(justChanged("other")).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(justChanged("queues")).toBe(false);
    stop();
  });
});

const DOMAINS = join(__dirname, "../../../backend/src/infra/agent/domains");

/** Every tool of the assistant that changes something, as its domain files declare them. */
function writeTools(): string[] {
  return readdirSync(DOMAINS, { withFileTypes: true }).filter((entry) => entry.isDirectory()).flatMap(({ name: domain }) => {
    const file = join(DOMAINS, domain, "domain.json");
    const { tools = [] } = JSON.parse(readFileSync(file, "utf8")) as { tools?: { name: string; effect: string }[] };
    return tools.filter((tool) => tool.effect === "propose").map((tool) => tool.name);
  });
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !name.includes(".test.") ? [readFileSync(path, "utf8")] : [];
  });
}

describe("every change the assistant can make reaches an open page", () => {
  it("says what each write tool changes", () => {
    const tools = writeTools();
    expect(tools.length).toBeGreaterThan(40);
    expect(tools.filter((tool) => !(tool in TOOL_TOPICS))).toEqual([]);
  });

  it("has a page that reads each of those again", () => {
    const code = ["app", "components", "hooks"].flatMap((dir) => sources(join(__dirname, "../..", dir))).join("\n");
    const read = new Set([...code.matchAll(/useSiteChanges\(\s*\[([^\]]*)\]/g)].flatMap((call) => [...call[1].matchAll(/"([a-z]+)"/g)].map((topic) => topic[1])));
    const written = new Set(Object.values(TOOL_TOPICS).flat());
    expect([...written].filter((topic) => !read.has(topic))).toEqual([]);
  });
});
