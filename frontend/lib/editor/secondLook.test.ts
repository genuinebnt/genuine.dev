import { describe, expect, it } from "vitest";
import { lookAt } from "./secondLook";

const said = (answer: string) => lookAt(async () => answer, "text");

describe("lookAt", () => {
  it("tells a drawing with nothing wrong from an answer that cannot be read", async () => {
    expect(await said('{"problems": []}')).toEqual([]);
    expect(await said("Looks great!")).toBeNull();
    expect(await said('{"problems": "none"}')).toBeNull();
  });

  it("keeps only sentences, and not more than fit back into a question", async () => {
    const found = await said(JSON.stringify({ problems: ["The arrow points at the API.", "", 4, "x".repeat(900), "b", "c", "d", "e"] }));
    expect(found?.[0]).toBe("The arrow points at the API.");
    expect(found?.every((problem) => problem.length <= 200)).toBe(true);
    expect(found).toHaveLength(5);
  });
});
