import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { areaProps, fieldProps } from "./fieldKinds";

describe("fieldProps", () => {
  it("gives a slug no capital, no autocorrect and no spell check", () => {
    expect(fieldProps("slug")).toMatchObject({ autoCapitalize: "off", autoCorrect: "off", spellCheck: false, autoComplete: "off" });
  });

  it("gives an address the URL keyboard and a Go key", () => {
    expect(fieldProps("url")).toMatchObject({ inputMode: "url", enterKeyHint: "go", autoCapitalize: "off" });
  });

  it("gives an email address the email keyboard, the browser's email and a Next key", () => {
    expect(fieldProps("email")).toMatchObject({ inputMode: "email", autoComplete: "email", enterKeyHint: "next", spellCheck: false });
  });

  it("gives a number the numeric pad and a Done key, and a decimal the pad with a point", () => {
    expect(fieldProps("number")).toMatchObject({ inputMode: "numeric", enterKeyHint: "done" });
    expect(fieldProps("decimal")).toMatchObject({ inputMode: "decimal", enterKeyHint: "done" });
  });

  it("gives a search box the Search key", () => {
    expect(fieldProps("search")).toMatchObject({ inputMode: "search", enterKeyHint: "search" });
  });

  it("lets prose keep spell check and capitals, but never fills it in for the browser", () => {
    const text = fieldProps("text");
    expect(text.spellCheck).toBeUndefined();
    expect(text).toMatchObject({ autoCapitalize: "sentences", autoComplete: "off" });
  });

  it("takes an override for the odd one out", () => {
    expect(fieldProps("password", { autoComplete: "new-password" }).autoComplete).toBe("new-password");
  });
});

describe("areaProps", () => {
  it("keeps the Enter key on a multi-line field, except for a message that Enter sends", () => {
    expect(areaProps("text").enterKeyHint).toBe("enter");
    expect(areaProps("code").enterKeyHint).toBe("enter");
    expect(areaProps("chat").enterKeyHint).toBe("send");
  });
});

/** Every `<input>` and `<textarea>` under app/ and components/, as [path:line, spreads fieldProps or areaProps]. */
function fields(): [string, boolean][] {
  const found: [string, boolean][] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (path.endsWith(".tsx")) scan(path);
    }
  };
  const scan = (path: string) => {
    const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && ["input", "textarea"].includes(node.tagName.getText())) {
        const type = node.attributes.properties.find((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === "type");
        // Files, hidden values and the controls the browser draws itself carry no keyboard.
        const keyless = type && /["'](file|hidden|checkbox|radio|range)["']/.test(type.getText());
        const spreads = node.attributes.properties.some((attribute) => ts.isJsxSpreadAttribute(attribute) && /^(fieldProps|areaProps)\(/.test(attribute.expression.getText()));
        if (!keyless) found.push([`${path}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`, spreads]);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  };
  walk("app");
  walk("components");
  return found;
}

describe("every field says what it holds", () => {
  it("spreads fieldProps(kind) or areaProps(kind) on each input and textarea", () => {
    expect(fields().filter(([, spreads]) => !spreads).map(([where]) => where)).toEqual([]);
  });
});
