import { describe, expect, it } from "vitest";
import { findImages, imageDimensions, imageFileProblem, MAX_IMAGE_BYTES, placesInWords, thumbnail, type MediaAsset } from "./media";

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

const image = (original_name: string, extra: Partial<MediaAsset> = {}): MediaAsset => ({
  url: `/uploads/${original_name}`,
  original_name,
  mime: "image/png",
  byte_size: 100,
  created_at: "2026-12-01T00:00:00Z",
  unused: false,
  places: 1,
  generated: false,
  ...extra,
});

it("finds images by name, use and order", () => {
  const assets = [
    image("ring-10.png", { byte_size: 5, created_at: "2026-12-03T00:00:00Z" }),
    image("ring-2.png", { byte_size: 50, unused: true, places: 0 }),
    image("raft.png", { byte_size: 20, created_at: "2026-12-02T00:00:00Z" }),
  ];
  const names = (...args: [string, "all" | "used" | "unused", "newest" | "largest" | "name"]) => findImages(assets, ...args).map((a) => a.original_name);
  expect(names("RING", "all", "name")).toEqual(["ring-2.png", "ring-10.png"]);
  expect(names("", "unused", "newest")).toEqual(["ring-2.png"]);
  expect(names("", "all", "newest")).toEqual(["ring-10.png", "raft.png", "ring-2.png"]);
  expect(names("", "used", "largest")).toEqual(["raft.png", "ring-10.png"]);
});

it("never calls an image unused while an older version or the Trash holds it", () => {
  expect(placesInWords(image("a.png", { places: 3 }))).toBe("3 places");
  expect(placesInWords(image("a.png", { places: 0 }))).toBe("older versions only");
  expect(placesInWords(image("a.png", { places: 0, unused: true }))).toBe("not used");
});

it("reads the size from the address and shows the small copy only where one was made", () => {
  expect(imageDimensions("/uploads/a-1600x900.png")).toBe("1600 × 900");
  expect(imageDimensions("/uploads/old.png")).toBeNull();
  expect(thumbnail("/uploads/a-1600x900.png")).toBe("/uploads/a-1600x900-480w.webp");
  expect(thumbnail("/uploads/a-480x300.png")).toBe("/uploads/a-480x300.png");
  expect(thumbnail("/uploads/a-1600x900.gif")).toBe("/uploads/a-1600x900.gif");
});
