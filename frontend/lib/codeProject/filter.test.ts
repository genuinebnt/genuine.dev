import { describe, expect, it } from "vitest";
import { visibleForFilter } from "./filter";

const files = ["Cargo.toml", "src/main.rs", "src/ring.rs", "src/io/reader.rs", "README.md"];

describe("explorer filter", () => {
  it("shows everything when nothing is typed", () => {
    expect(visibleForFilter(files, "  ")).toBeNull();
  });

  it("keeps matching files and the folders above them", () => {
    expect(visibleForFilter(files, "read")).toEqual(new Set(["src/io/reader.rs", "src/", "src/io/", "README.md"]));
  });

  it("needs every word to match, in any order, ignoring case", () => {
    expect(visibleForFilter(files, "RS src")).toEqual(new Set(["src/main.rs", "src/ring.rs", "src/io/reader.rs", "src/", "src/io/"]));
    expect(visibleForFilter(files, "toml src")).toEqual(new Set());
  });
});
