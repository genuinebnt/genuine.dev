import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isAdminPage } from "../adminPages";
import { places } from "./places";

const FILE = resolve(__dirname, "../../../backend/src/infra/agent/data/places.json");

describe("the places the assistant can point to", () => {
  it("are the ones the backend holds", () => {
    const wanted = `[\n${places().map((place) => JSON.stringify(place)).join(",\n")}\n]\n`;
    if (process.env.UPDATE_GENERATED === "1") writeFileSync(FILE, wanted);
    expect(readFileSync(FILE, "utf8"), "stale: run `UPDATE_GENERATED=1 npx vitest run lib/admin/places.test.ts`").toBe(wanted);
  });

  it("each open a page of the admin", () => {
    expect(places().filter((place) => place.kind !== "block" && !isAdminPage(place.at))).toEqual([]);
  });
});
