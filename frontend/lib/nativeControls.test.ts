import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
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

  it("hides every file input behind a styled trigger and restricts what it accepts", () => {
    const found = sources().flatMap(([path, text]) => {
      const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const hits: string[] = [];
      const visit = (node: ts.Node) => {
        if (ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "input") {
          const names = node.attributes.properties.flatMap((attribute) => (ts.isJsxAttribute(attribute) ? [attribute.name.getText()] : []));
          const isFile = node.attributes.properties.some((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === "type" && attribute.initializer?.getText().includes("file"));
          if (isFile && !(names.includes("hidden") && names.includes("accept"))) hits.push(`${path}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
      return hits;
    });
    expect(found).toEqual([]);
  });

  it("uses useConfirm, not window dialogs", () => {
    const definesOwnConfirm = (_: string, text: string) => /(function|const) confirm\b/.test(text);
    expect(offenders(/(?<![\w.])(alert|prompt)\(|window\.(alert|confirm|prompt)\(/)).toEqual([]);
    expect(offenders(/(?<![\w.])confirm\(/, definesOwnConfirm)).toEqual([]);
  });

  it("uses data-tip, not the native title bubble, on elements and links", () => {
    const found = sources().flatMap(([path, text]) => {
      const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const hits: string[] = [];
      const visit = (node: ts.Node) => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const tag = node.tagName.getText();
          // An iframe's title is its accessible name, not a tooltip.
          const isElement = (/^[a-z]/.test(tag) && tag !== "iframe") || tag === "Link";
          const hasTitle = node.attributes.properties.some((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === "title");
          if (isElement && hasTitle) hits.push(`${path}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
      return hits;
    });
    expect(found).toEqual([]);
  });
});
