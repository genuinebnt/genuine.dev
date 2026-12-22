import { describe, expect, it } from "vitest";
import { defaultModel, keepAll, routeProblem, sizeNeedsMoreModels, withChoice, withEscalation, type ExtraModelView } from "./models";

describe("extra models", () => {
  it("knows a default name for Anthropic tiers and asks for one elsewhere", () => {
    expect(defaultModel("anthropic", "deep")).toBe("claude-opus-5-5");
    expect(defaultModel("openai", "deep")).toBeNull();
  });

  it("refuses a built-in, a malformed or a repeated route name", () => {
    expect(routeProblem("fast", [])).toMatch(/built-in/);
    expect(routeProblem("Bad Name", [])).toMatch(/lowercase/);
    expect(routeProblem("opus", ["opus"])).toMatch(/exists/);
    expect(routeProblem("opus", [])).toBeNull();
  });

  it("saves the models already there without sending their keys", () => {
    const view: ExtraModelView = { route: "opus", provider: "anthropic", model: null, model_in_use: "claude-opus-5-5", tier: "deep", api_key_masked: "sk-...abcd", base_url: null };
    const [update] = keepAll([view]);
    expect(update).toEqual({ route: "opus", provider: "anthropic", model: null, tier: "deep", base_url: null });
    expect("api_key" in update).toBe(false);
  });

  it("says a panel of 3 needs 3 models set up", () => {
    expect(sizeNeedsMoreModels(1, 1)).toBe(false);
    expect(sizeNeedsMoreModels(3, 2)).toBe(true);
    expect(sizeNeedsMoreModels(2, 2)).toBe(false);
  });

  it("sets and clears an agent's model without touching the others", () => {
    const set = withChoice({ writer: "opus" }, "assistant", "gpt");
    expect(set).toEqual({ writer: "opus", assistant: "gpt" });
    expect(withChoice(set, "writer", null)).toEqual({ assistant: "gpt" });
  });
});

describe("withEscalation", () => {
  it("lists an agent once when it is switched on and drops it when it is switched off", () => {
    const on = withEscalation(withEscalation([], "assistant", true), "assistant", true);
    expect(on).toEqual(["assistant"]);
    expect(withEscalation([...on, "writer"], "assistant", false)).toEqual(["writer"]);
  });
});
