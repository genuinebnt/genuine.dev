import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { uiContract } from "./contract";

const FILE = path.resolve(__dirname, "../../../backend/src/infra/agent/domains/ui/domain.json");

describe("the ui contract the backend registers", () => {
  it("is what the actions say", () => {
    const wanted = `${JSON.stringify(uiContract(), null, 2)}\n`;
    if (process.env.UPDATE_GENERATED === "1") writeFileSync(FILE, wanted);
    expect(readFileSync(FILE, "utf8"), "stale: run `UPDATE_GENERATED=1 npx vitest run lib/actions`").toBe(wanted);
  });
});
