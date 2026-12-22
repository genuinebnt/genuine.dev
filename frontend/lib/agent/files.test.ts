import { describe, expect, it } from "vitest";
import { describeFile, refuseFile, unreadWarning } from "./files";

const file = (name: string, type: string, size: number) => ({ name, type, size });

describe("refuseFile", () => {
  it("takes pictures, PDFs and text, whatever the browser calls a code file", () => {
    for (const ok of [file("a.png", "image/png", 9_000_000), file("a.pdf", "application/pdf", 9_000_000), file("a.csv", "text/csv", 4_000), file("lib.rs", "", 4_000), file("drawing.svg", "image/svg+xml", 4_000)]) {
      expect(refuseFile(ok, 0), ok.name).toBeNull();
    }
  });

  it("says why it refuses anything else", () => {
    expect(refuseFile(file("a.zip", "application/zip", 10), 0)).toMatch(/not a picture, a PDF or a text file/);
    expect(refuseFile(file("big.txt", "text/plain", 900_000), 0)).toMatch(/larger than 100 KB/);
    expect(refuseFile(file("big.pdf", "application/pdf", 11 * 1024 * 1024), 0)).toMatch(/larger than 10 MB/);
    expect(refuseFile(file("a.txt", "text/plain", 1), 6)).toMatch(/Up to 6/);
    expect(refuseFile(file("a.txt", "text/plain", 0), 0)).toMatch(/empty/);
  });
});

describe("unreadWarning", () => {
  const files = [{ name: "a.png", type: "image/png" }, { name: "a.pdf", type: "application/pdf" }];

  it("names only what the model is not shown", () => {
    expect(unreadWarning(files, { pictures: true, pdf: true })).toBeNull();
    expect(unreadWarning(files, { pictures: true, pdf: false })).toMatch(/does not read PDFs/);
    expect(unreadWarning(files, { pictures: false, pdf: false })).toMatch(/pictures or PDFs/);
  });

  it("stays quiet until the server has said what the model reads", () => {
    expect(unreadWarning(files, null)).toBeNull();
  });
});

describe("describeFile", () => {
  it("goes by the file's own ending, because every text file has one media type", () => {
    expect(describeFile("notes.md", "text/plain", 4_096)).toBe("MD · 4 KB");
    expect(describeFile("Makefile", "text/plain", 4_096)).toBe("TXT · 4 KB");
  });
});
