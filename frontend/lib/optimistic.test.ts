import { describe, expect, it } from "vitest";
import { createOptimisticRunner, type OptimisticSpec } from "./optimistic";

/** A list item whose `done` flag the action flips; `send` is held open until the test settles it. */
function harness(options: { reason?: (error: unknown) => string | null } = {}) {
  const state = { done: false, log: [] as string[] };
  const pending: { resolve: (value: string) => void; reject: (error: unknown) => void }[] = [];
  const spec: OptimisticSpec<{ id: string; done: boolean }, string> = {
    keyOf: (input) => input.id,
    apply: (input) => {
      state.done = input.done;
      state.log.push(`apply ${input.done}`);
    },
    send: (input) =>
      new Promise((resolve, reject) => {
        state.log.push(`send ${input.done}`);
        pending.push({ resolve, reject });
      }),
    rollback: (input) => {
      state.done = !input.done;
      state.log.push(`rollback ${input.done}`);
    },
    settle: (result) => state.log.push(`settle ${result}`),
    reasonOf: options.reason,
  };
  let seen = new Map();
  const runner = createOptimisticRunner(() => spec, (refusals) => (seen = new Map(refusals)));
  return { state, pending, runner, seen: () => seen };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("optimistic action", () => {
  it("shows the change before the server has answered", async () => {
    const { state, runner } = harness();
    void runner.run({ id: "a", done: true });
    await flush();
    expect(state.done).toBe(true);
    expect(state.log).toEqual(["apply true", "send true"]);
  });

  it("keeps the change and adopts the server's answer when it accepts", async () => {
    const { state, pending, runner } = harness();
    const result = runner.run({ id: "a", done: true });
    await flush();
    pending[0].resolve("server");
    expect(await result).toBe(true);
    expect(state.done).toBe(true);
    expect(state.log).toContain("settle server");
  });

  it("puts the item back and remembers the refusal when the server refuses", async () => {
    const { state, pending, runner, seen } = harness({ reason: () => "Locked by another edit" });
    const result = runner.run({ id: "a", done: true });
    await flush();
    pending[0].reject(new Error("409"));
    expect(await result).toBe(false);
    expect(state.done).toBe(false);
    expect(seen().get("a")).toEqual({ input: { id: "a", done: true }, reason: "Locked by another edit" });
  });

  it("applies and sends again on retry, and clears the refusal when it goes through", async () => {
    const { state, pending, runner, seen } = harness();
    const first = runner.run({ id: "a", done: true });
    await flush();
    pending[0].reject(new Error("503"));
    await first;
    const again = runner.retry("a");
    await flush();
    expect(state.done).toBe(true);
    expect(seen().size).toBe(0);
    pending[1].resolve("ok");
    expect(await again).toBe(true);
  });

  it("runs actions on one item one after another, so a rollback never undoes a newer change", async () => {
    const { state, pending, runner } = harness();
    const first = runner.run({ id: "a", done: true });
    const second = runner.run({ id: "a", done: false });
    await flush();
    expect(pending).toHaveLength(1);
    pending[0].resolve("one");
    await first;
    await flush();
    pending[1].resolve("two");
    await second;
    expect(state.log.filter((entry) => entry.startsWith("send"))).toEqual(["send true", "send false"]);
  });

  it("does not hold up another item", async () => {
    const { pending, runner } = harness();
    void runner.run({ id: "a", done: true });
    void runner.run({ id: "b", done: true });
    await flush();
    expect(pending).toHaveLength(2);
  });

  it("forgets a refusal on dismiss", async () => {
    const { pending, runner, seen } = harness();
    const result = runner.run({ id: "a", done: true });
    await flush();
    pending[0].reject(new Error("500"));
    await result;
    runner.dismiss("a");
    expect(seen().size).toBe(0);
    expect(await runner.retry("a")).toBe(false);
  });

  it("tells the screen about a refusal again after being detached and attached, as strict mode does on mount", async () => {
    const { pending, runner, seen } = harness();
    const detach = runner.attach();
    detach();
    runner.attach();
    const result = runner.run({ id: "a", done: true });
    await flush();
    pending[0].reject(new Error("500"));
    await result;
    expect(seen().size).toBe(1);
  });
});
