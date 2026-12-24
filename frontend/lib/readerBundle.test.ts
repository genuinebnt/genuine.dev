import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/** Every file the page pulls in before anything is asked for, with the file that brought it. */
function loadedWith(entry: string): Map<string, string | null> {
  const root = path.resolve(__dirname, "..");
  const seen = new Map<string, string | null>([[path.join(root, entry), null]]);
  for (const file of seen.keys()) {
    if (!/\.tsx?$/.test(file) || !existsSync(file)) continue;
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
    for (const name of importsOf(source)) {
      const found = name.startsWith(".") ? resolved(path.resolve(path.dirname(file), name)) : name;
      if (found && !seen.has(found)) seen.set(found, file);
    }
  }
  return seen;
}

/** The modules a file imports for their values: types are gone from the build, and `import()` loads when it is called. */
function importsOf(source: ts.SourceFile): string[] {
  return source.statements.flatMap((statement) => {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return [];
    if (!statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) return [];
    if (ts.isExportDeclaration(statement)) return statement.isTypeOnly ? [] : [statement.moduleSpecifier.text];
    const clause = statement.importClause;
    const named = clause?.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : null;
    const onlyTypes = clause?.isTypeOnly || (named !== null && !clause?.name && named.length > 0 && named.every((element) => element.isTypeOnly));
    return onlyTypes ? [] : [statement.moduleSpecifier.text];
  });
}

const resolved = (base: string) => ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((ending) => base + ending).find((file) => existsSync(file) && statSync(file).isFile());

/** What only the editor needs: its library, and the list of every block with its words. */
const EDITOR_ONLY = /^@tiptap\/|\/lib\/editor\/(blocks|directives\.generated)\b/;

describe("what a reader's page brings", () => {
  it.each(["app/layout.tsx", "app/writing/[slug]/page.tsx", "app/page.tsx", "app/writing/page.tsx"])("%s leaves the editor's code to the editor", (page) => {
    const loaded = loadedWith(page);
    const brought = [...loaded].filter(([file]) => EDITOR_ONLY.test(file)).map(([file, by]) => `${file} by ${by}`);
    expect(loaded.size).toBeGreaterThan(50);
    expect(brought).toEqual([]);
  });
});
