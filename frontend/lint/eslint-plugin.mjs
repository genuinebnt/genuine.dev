/** ESLint rules that keep shared code shared. The CSS half is stylelint-plugin.mjs. */
import { dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { copiesIn } from "./copiedFunctions.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const noCopiedFunction = {
  meta: { type: "problem", schema: [], messages: { copied: "This function is a copy of the one at {{first}}: keep one, export it and use it in both places." } },
  create(context) {
    return {
      Program() {
        for (const { line, first } of copiesIn(ROOT).get(relative(ROOT, context.filename)) ?? [])
          context.report({ loc: { line, column: 0 }, messageId: "copied", data: { first } });
      },
    };
  },
};

/** `n === 1 ? one : many`, whichever way round it is written: what is counted and the two endings. */
function countTest(node) {
  if (node?.type !== "ConditionalExpression" || node.test.type !== "BinaryExpression" || node.test.right.value !== 1) return null;
  if (node.test.operator === "===") return { counted: node.test.left, one: node.consequent, many: node.alternate };
  if (node.test.operator === "!==") return { counted: node.test.left, one: node.alternate, many: node.consequent };
  return null;
}

const usePlural = {
  meta: { type: "suggestion", schema: [], messages: { plural: "Use plural(count, one, many) from lib/plural: it also groups thousands." } },
  create(context) {
    const text = (node) => context.sourceCode.getText(node);
    /** `parts` is what is written in order: an expression node, or a string for the words between. */
    const check = (parts) => {
      parts.forEach((part, i) => {
        const test = typeof part === "string" ? null : countTest(part);
        if (!test) return;
        const counted = text(test.counted);
        const isCount = (node) => node && typeof node !== "string" && (text(node) === counted || text(node).startsWith(`${counted}.toLocaleString(`));
        const before = parts[i - 1];
        const wholeWords = before === " " && isCount(parts[i - 2]);
        const endingOnly = test.one.value === "" && ((typeof before === "string" && /^ [^\s·,.:;()]+$/.test(before) && isCount(parts[i - 2])) || (before && typeof before !== "string" && parts[i - 2] === " " && isCount(parts[i - 3])));
        if (wholeWords || endingOnly) context.report({ node: part, messageId: "plural" });
      });
    };
    return {
      TemplateLiteral: (node) => check(node.quasis.flatMap((quasi, i) => [quasi.value.cooked, node.expressions[i]]).filter((part) => part !== undefined && part !== "")),
      "JSXElement, JSXFragment": (node) => check(node.children.map((child) => (child.type === "JSXText" ? child.value : child.type === "JSXExpressionContainer" ? child.expression : child))),
    };
  },
};

const plugin = { rules: { "no-copied-function": noCopiedFunction, "use-plural": usePlural } };

export default plugin;
