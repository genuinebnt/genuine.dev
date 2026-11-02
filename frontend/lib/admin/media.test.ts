import { describe, expect, it } from "vitest";
import { imageFileProblem, MAX_IMAGE_BYTES } from "./media";

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describe("imageFileProblem", () => {
  it("accepts a small PNG", () => {
    expect(imageFileProblem(file("a.png", "image/png"))).toBeNull();
  });

  it("rejects a non-image dropped onto the dropzone", () => {
    expect(imageFileProblem(file("notes.pdf", "application/pdf"))).toContain("notes.pdf");
  });

  it("rejects a file over the server limit and names the limit", () => {
    expect(imageFileProblem(file("big.jpg", "image/jpeg", MAX_IMAGE_BYTES + 1))).toContain("5.0 MB");
  });
});
