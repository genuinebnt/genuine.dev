import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Source files under app/ and components/, as [relative path, text]. */
function sources(): [string, string][] {
  const found: [string, string][] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx$/.test(entry.name)) found.push([path, readFileSync(path, "utf8")]);
    }
  };
  walk("app");
  walk("components");
  return found;
}

/** Lines of every file matching `pattern`, as "path:line". */
function offenders(pattern: RegExp, skip: (path: string, text: string) => boolean = () => false): string[] {
  return sources().flatMap(([path, text]) =>
    skip(path, text) ? [] : text.split("\n").flatMap((line, index) => (pattern.test(line) ? [`${path}:${index + 1}`] : [])),
  );
}

describe("no browser-default controls", () => {
  it("uses components/ui/Select, not <select> or <datalist>", () => {
    expect(offenders(/<(select|datalist)[\s>]/)).toEqual([]);
  });

  it("uses DateTimeField, ColorField, Checkbox and NumberField, not native input types", () => {
    expect(offenders(/type=["'](date|time|datetime-local|month|week|color|number|checkbox|radio)["']/)).toEqual([]);
  });

  it("uses useConfirm, not window dialogs", () => {
    const definesOwnConfirm = (_: string, text: string) => /(function|const) confirm\b/.test(text);
    expect(offenders(/(?<![\w.])(alert|prompt)\(|window\.(alert|confirm|prompt)\(/)).toEqual([]);
    expect(offenders(/(?<![\w.])confirm\(/, definesOwnConfirm)).toEqual([]);
  });
});
