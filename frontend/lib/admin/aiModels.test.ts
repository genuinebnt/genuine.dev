import { describe, expect, it } from "vitest";
import { aiConnected, listProblem, modelRows, pickOf, pickProblem, pickValue, savedPicks, typedRows } from "./aiModels";
import type { AiSettingsView, OfferedModels } from "./client";

const view = (change: Partial<AiSettingsView> = {}): AiSettingsView => ({
  provider: "anthropic",
  model: "strong",
  fast_provider: null,
  fast_model: null,
  sharing: { readers_may_use_main: false, small_jobs: "readers", own_work: "main" },
  thinking: "normal",
  api_keys_masked: { anthropic: "sk-...1234" },
  base_url: null,
  ...change,
});

const offered: OfferedModels = {
  providers: [
    { provider: "anthropic", models: [
      { name: "light", can: null },
      { name: "strong", can: null },
    ], problem: null },
    { provider: "gemini", models: [], problem: "the provider refused the key" },
    {
      provider: "openrouter",
      models: [
        { name: "maker/able", can: { see: true, use_tools: true } },
        { name: "maker/plain", can: { see: false, use_tools: false } },
      ],
      problem: null,
    },
  ],
  main_gone: false,
  readers_gone: false,
};

describe("a model picked from the list", () => {
  it("keeps its provider and a name with slashes in it", () => {
    const pick = { provider: "openai-compatible", model: "maker/model-7b" } as const;
    expect(pickOf(pickValue(pick))).toEqual(pick);
    expect(pickOf(pickValue(null))).toBeNull();
  });

  it("stays in the list when its provider does not list it", () => {
    const old = { provider: "anthropic", model: "retired" } as const;
    expect(modelRows(offered, old).map(({ label }) => label)).toEqual(["retired", "light", "strong", "maker/able", "maker/plain"]);
    expect(modelRows(offered, { provider: "anthropic", model: "light" })).toHaveLength(4);
    expect(modelRows(null, old)).toHaveLength(1);
  });

  it("says when it has no key or is retired", () => {
    const pick = { provider: "gemini", model: "light" } as const;
    expect(pickProblem(pick, { anthropic: "x" }, false, offered)).toContain("no key for Gemini");
    expect(pickProblem(pick, { gemini: "x" }, true, offered)).toContain("no longer offers “light”");
    expect(pickProblem(pick, { gemini: "x" }, false, offered)).toBeNull();
    expect(pickProblem(null, {}, true, null)).toBeNull();
  });

  it("says what it cannot do, and warns only when the assistant could not run on it", () => {
    expect(modelRows(offered, null).map(({ detail }) => detail)).toEqual(["Anthropic", "Anthropic", "OpenRouter", "OpenRouter · no pictures · no tools"]);
    const keys = { openrouter: "x" };
    expect(pickProblem({ provider: "openrouter", model: "maker/able" }, keys, false, offered)).toBeNull();
    expect(pickProblem({ provider: "openrouter", model: "maker/plain" }, keys, false, offered)).toContain("has no tools");
  });
});

describe("the saved models", () => {
  it("gives the readers' model the owner's provider unless it has its own", () => {
    expect(savedPicks(view({ fast_model: "light" })).readers).toEqual({ provider: "anthropic", model: "light" });
    expect(savedPicks(view({ fast_model: "light", fast_provider: "gemini" })).readers).toEqual({ provider: "gemini", model: "light" });
    expect(savedPicks(view()).readers).toBeNull();
  });

  it("are connected by the key of the one that does the owner's work", () => {
    expect(aiConnected(view())).toBe(true);
    expect(aiConnected(view({ provider: "gemini" }))).toBe(false);
    expect(aiConnected(view({ provider: "gemini", model: "", fast_model: "light", fast_provider: "anthropic" }))).toBe(true);
  });
});

it("offers a typed name at every provider with a key", () => {
  expect(typedRows({ anthropic: "x", gemini: "y" }, "new-one").map(({ value }) => value)).toEqual(["anthropic/new-one", "gemini/new-one"]);
});

it("says why a provider's models are missing", () => {
  expect(listProblem(offered, "gemini")).toBe("Its models could not be listed: the provider refused the key.");
  expect(listProblem(offered, "anthropic")).toBeNull();
});
