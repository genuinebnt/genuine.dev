import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readdirSync("styles")
  .filter((file) => file.endsWith(".scss"))
  .map((file) => ({ file, text: readFileSync(`styles/${file}`, "utf8") }));

describe("the small bar", () => {
  it("is drawn in one place: a card says only how wide its bar is and where it lies", () => {
    const drawing = styles.filter(({ text }) => /\.k-fill(\.[a-z]+)*(::before|::after)|var\(--filled\)/.test(text)).map(({ file }) => file);
    expect(drawing).toEqual(["_fill-bar.scss"]);
  });

  // The ways the copies were drawn: a colour that stops at a share of the box, or a fill scaled to it.
  it("has no copy drawn by hand", () => {
    const copies = styles.flatMap(({ file, text }) =>
      text
        .split("\n")
        .filter((line) => /linear-gradient\(90deg, var\(--[a-z]+(, var\(--[a-z]+\))?\) (var\(--[a-z]+(, [\d.]+%?)?\)|calc\(var\(--)|scaleX\(var\(--[wp]\b/.test(line))
        .map((line) => `${file}: ${line.trim().slice(0, 60)}`),
    );
    // One piece for each part of a series: several bars in a row, not one.
    expect(copies).toEqual([expect.stringContaining("_home.scss: background: linear-gradient(90deg, var(--c) var(--f)"), expect.stringContaining("_phone-pages.scss: i { flex: 1; block-size: 5px;")]);
  });
});
