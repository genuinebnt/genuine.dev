import { describe, expect, it } from "vitest";
import { parseRunCommand, pickWorkflow } from "./workflowRun";

describe("parseRunCommand", () => {
  it("reads the name after /run", () => {
    expect(parseRunCommand("/run weekly-digest")).toBe("weekly-digest");
    expect(parseRunCommand("  /RUN  weekly digest ")).toBe("weekly digest");
  });

  it("reads a bare /run as no name yet", () => {
    expect(parseRunCommand("/run")).toBe("");
  });

  it("leaves other messages, even ones that mention run, to the model", () => {
    expect(parseRunCommand("run the weekly digest")).toBeNull();
    expect(parseRunCommand("/running late")).toBeNull();
    expect(parseRunCommand("please /run it")).toBeNull();
  });
});

describe("pickWorkflow", () => {
  const names = ["weekly-digest", "stale-drafts", "stale-links"];

  it("takes an exact name even when others also match it", () => {
    expect(pickWorkflow("stale-drafts", names)).toEqual({ kind: "one", name: "stale-drafts" });
  });

  it("takes the one routine the words fuzzy-match", () => {
    expect(pickWorkflow("weekly", names)).toEqual({ kind: "one", name: "weekly-digest" });
  });

  it("does not guess between two close matches", () => {
    const picked = pickWorkflow("stale", names);
    expect(picked.kind).toBe("many");
  });

  it("finds nothing for an unknown or empty name", () => {
    expect(pickWorkflow("zzz", names)).toEqual({ kind: "none" });
    expect(pickWorkflow("  ", names)).toEqual({ kind: "none" });
  });
});
