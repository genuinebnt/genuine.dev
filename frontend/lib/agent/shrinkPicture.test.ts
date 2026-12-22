import { describe, expect, it } from "vitest";
import { fittedSize, renamed } from "./shrinkPicture";

describe("fittedSize", () => {
  it("scales a photo down whole and leaves a small picture alone", () => {
    expect(fittedSize(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fittedSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("keeps a sliver at least a pixel wide", () => {
    expect(fittedSize(20_000, 3)).toEqual({ width: 2000, height: 1 });
  });
});

describe("renamed", () => {
  it("names the picture for what it became", () => {
    expect(renamed("IMG_1042.HEIC", "jpg")).toBe("IMG_1042.jpg");
    expect(renamed("board", "jpg")).toBe("board.jpg");
  });
});
