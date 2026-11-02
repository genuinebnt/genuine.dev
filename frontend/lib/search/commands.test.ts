import { describe, expect, it } from "vitest";
import { paletteCommands } from "./commands";

const ids = (over: { signedIn?: boolean; pathname?: string }) =>
  paletteCommands({ signedIn: false, pathname: "/", topics: ["rust"], run: () => {}, navigate: () => {}, ...over }).map((c) => c.id);

describe("paletteCommands", () => {
  it("offers reader commands only on a page that is read", () => {
    expect(ids({ pathname: "/writing/queue" })).toContain("contents");
    expect(ids({ pathname: "/graph" })).not.toContain("contents");
  });

  it("keeps author commands from signed-out readers", () => {
    const readers = ids({ pathname: "/writing/queue" });
    expect(readers).not.toContain("new-post");
    expect(readers).not.toContain("edit");
    expect(readers).toContain("sign-in");
  });

  it("offers publishing only while an editor is open", () => {
    expect(ids({ signedIn: true, pathname: "/writing/queue" })).not.toContain("editor-publish");
    expect(ids({ signedIn: true, pathname: "/admin/edit/queue" })).toContain("editor-publish");
  });

  it("offers editing the page being read to the signed-in author", () => {
    expect(ids({ signedIn: true, pathname: "/writing/queue" })).toContain("edit");
  });
});
