import { afterEach, describe, expect, it, vi } from "vitest";
import { CHAT_NAMES, type ChatSurface } from "./chat";
import { EDITOR_NAMES } from "./editorNames";
import { actionCommands, runAction } from "./registry";
import { registerSurface } from "./surfaces";

const releases: (() => void)[] = [];
afterEach(() => releases.splice(0).forEach((release) => release()));

function chat(over: Partial<ChatSurface> = {}) {
  const surface = { conversation: null, busy: false, mode: "edit", setPaused: vi.fn(), stop: vi.fn(), ...over } as unknown as ChatSurface;
  releases.push(registerSurface("chat", () => surface));
  return surface;
}
const offered = () => actionCommands().map(({ id }) => id);

describe("what actions are called", () => {
  it("is told apart by id, and by label", () => {
    const all = [...Object.values(EDITOR_NAMES), ...Object.values(CHAT_NAMES)].flatMap((names) => ("because" in names ? [] : [...names] as { id: string; label: string }[]));
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    expect(new Set(all.map(({ label }) => label)).size).toBe(all.length);
  });
});

describe("the chat's commands", () => {
  it("are not offered where there is no chat", () => {
    expect(offered()).toEqual([]);
  });

  it("offer Pause while something is going, and Resume once it is paused", () => {
    chat({ conversation: { pinned: false, paused: false, going: true }, busy: true });
    expect(offered()).toContain("pause");
    expect(offered()).not.toContain("resume");
    chat({ conversation: { pinned: false, paused: true, going: true } });
    expect(offered()).toContain("resume");
    expect(offered()).not.toContain("pause");
  });

  it("offer nothing for a conversation that has not started", () => {
    chat();
    expect(offered()).not.toContain("delete");
    expect(runAction("chat.remove").ok).toBe(false);
  });

  it("act on the chat that was used last", () => {
    const first = chat({ busy: true });
    const second = chat({ busy: true });
    runAction("chat.stop");
    expect(second.stop).toHaveBeenCalled();
    expect(first.stop).not.toHaveBeenCalled();
  });
});
