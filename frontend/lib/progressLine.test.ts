import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (folder: string, name: RegExp) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => name.test(file))
    .map((file) => ({ file, text: readFileSync(`${folder}/${file}`, "utf8") }));

describe("the progress line", () => {
  it("is drawn in one place, so a theme dresses it wherever it is used", () => {
    const drawing = read("components", /\.tsx$/).filter(({ text }) => /["'` ]k-line["'` ]/.test(text));
    expect(drawing.map(({ file }) => file)).toEqual(["ui/ProgressLine.tsx"]);
  });

  it("has colours that no other bar uses", () => {
    const filled = read("styles", /\.scss$/).filter(({ text }) => /90deg, var\(--acc\), var\(--vio\) 35%/.test(text));
    expect(filled.map(({ file }) => file)).toEqual(["_progress-line.scss"]);
  });
});
