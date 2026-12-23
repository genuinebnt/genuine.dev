/**
 * Functions written twice. Two copies of one function drift apart: a bug fixed in one stays in the other (ten copy buttons
 * each had their own way of failing in silence). Used by the ESLint rule `genuine/no-copied-function`.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const FOLDERS = ["app", "components", "hooks", "lib"];
/** Shorter functions are alike by chance, or because there is one way to write them. */
const LONG_ENOUGH = 45;

/** The words and signs of a node, without comments and layout. */
function tokensOf(node, source) {
  if (node.getChildCount(source) === 0) {
    const text = node.getText(source);
    return text ? [text] : [];
  }
  return node.getChildren(source).filter((child) => child.kind !== ts.SyntaxKind.JSDoc).flatMap((child) => tokensOf(child, source));
}

/** Every function in the files that says the same as an earlier one, by its parameters and body. `files` is `[{ name, text }]`. */
export function copiedFunctions(files) {
  const first = new Map();
  const copies = [];
  for (const { name, text } of files) {
    const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, false, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node) => {
      if (ts.isFunctionLike(node) && node.body) {
        const tokens = [...node.parameters.flatMap((parameter) => tokensOf(parameter, source)), "=>", ...tokensOf(node.body, source)];
        if (tokens.length >= LONG_ENOUGH) {
          const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
          const key = tokens.join(" ");
          const original = first.get(key);
          if (original) {
            copies.push({ file: name, line, first: original });
            // What is inside a copy is a copy too; one finding is enough.
            return;
          }
          first.set(key, `${name}:${line}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return copies;
}

function sourceFiles(root) {
  return FOLDERS.flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name)),
  ).sort();
}

const found = new Map();
/** The copies in the app at `root`, by file. Read once: a lint run looks at one state of the code. */
export function copiesIn(root) {
  if (!found.has(root)) {
    const files = sourceFiles(root).map((path) => ({ name: relative(root, path), text: readFileSync(path, "utf8") }));
    found.set(root, Map.groupBy(copiedFunctions(files), (copy) => copy.file));
  }
  return found.get(root);
}
