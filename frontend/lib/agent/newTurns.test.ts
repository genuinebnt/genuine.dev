// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { onNewTurn, tellNewTurn, tellOtherTabs } from "./newTurns";

const turn = { thread: "t1", run: "r1" };
/** What the browser does in a tab when another tab writes to the store they share. */
const fromAnotherTab = (newValue: string) => window.dispatchEvent(new StorageEvent("storage", { key: "genuine:assistant.new-turn", newValue }));

describe("new turns", () => {
  const heard = vi.fn();
  const leave = onNewTurn(heard);
  afterEach(() => heard.mockClear());

  it("reach this page's chat when they were asked outside it, and not when the chat asked", () => {
    tellOtherTabs(turn);
    expect(heard).not.toHaveBeenCalled();
    tellNewTurn(turn);
    expect(heard).toHaveBeenCalledExactlyOnceWith(turn);
  });

  it("are heard from another tab", () => {
    fromAnotherTab(window.localStorage.getItem("genuine:assistant.new-turn") ?? "");
    expect(heard).toHaveBeenCalledExactlyOnceWith(turn);
  });

  it("are left out when the store holds something else", () => {
    fromAnotherTab("{");
    fromAnotherTab('{"thread":"t1"}');
    expect(heard).not.toHaveBeenCalled();
  });

  it("are no longer heard after leaving", () => {
    leave();
    tellNewTurn(turn);
    fromAnotherTab(JSON.stringify(turn));
    expect(heard).not.toHaveBeenCalled();
  });
});
