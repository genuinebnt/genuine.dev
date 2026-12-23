import { describe, expect, it } from "vitest";
import { rankSuggestions } from "../search/suggest";
import { documentSettings, sectionOfField, settingSuggestions } from "./documentSettings";

const names = (kind: string, status = "draft", hasPicture = false) => documentSettings({ kind, status, hasPicture }).map((setting) => setting.name);

describe("documentSettings", () => {
  it("lists only what this kind of document has", () => {
    expect(names("post")).toEqual(expect.arrayContaining(["Series", "Level", "Due date", "CTF event"]));
    expect(names("wiki")).toContain("Book");
    expect(names("wiki")).not.toContain("Series");
    expect(names("post", "published")).not.toContain("Due date");
  });

  it("offers the alt text only once there is a picture to describe", () => {
    expect(names("post")).not.toContain("Cover alt text");
    expect(names("post", "draft", true)).toContain("Cover alt text");
  });

  it("finds a setting by what else it is called, and takes a request for none of them", () => {
    const items = settingSuggestions(documentSettings({ kind: "post", status: "draft", hasPicture: false }));
    expect(rankSuggestions(items, "slug", 1)[0]?.value).toBe("Address");
    expect(rankSuggestions(items, "original", 1)[0]?.value).toBe("Canonical address");
    expect(rankSuggestions(items, "make the summary shorter", 1)).toEqual([]);
  });

  it("opens a section only for a field that is inside one", () => {
    expect(sectionOfField("coverAlt")).toBe("cover");
    expect(sectionOfField("summary")).toBeNull();
  });
});
