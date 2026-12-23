import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText, copyWithToast } from "./copyCheck";
import { getToasts } from "./toast";

afterEach(() => vi.unstubAllGlobals());

describe("copying", () => {
  it("answers false where the page has no clipboard or the browser refuses", async () => {
    vi.stubGlobal("navigator", {});
    expect(await copyText("words")).toBe(false);
    vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new Error("denied")) } });
    expect(await copyText("words")).toBe(false);
  });

  it("says in a toast that nothing was copied", async () => {
    vi.stubGlobal("navigator", {});
    await copyWithToast("words", "Link copied");
    expect(getToasts().at(-1)).toMatchObject({ tone: "error", text: "Couldn't copy" });
  });
});
