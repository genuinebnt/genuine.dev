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

/** What a chain or a command may do outside an action: move the cursor, and open, close or colour something. None of it changes the text. */
const KEEPS_TEXT = new Set(
  `focus blur run setMeta setTextSelection setNodeSelection scrollIntoView closeSource closeDrawingAsk askDrawing openCodeWindow closeCases tryCases dropPastedLink askPastedLink askLink
  showFound showSpoken setDiffLayout stopAsking putRewrites removeRewrites rejectRewrite restoreRewrite dismissSuggestion showGhost dismissGhost`.split(/\s+/),
);
const MOVES_ONLY = new Set(["setSelection", "setMeta", "scrollIntoView", "doc", "selection"]);

const calledName = ({ callee }) => (callee.type === "MemberExpression" && !callee.computed ? callee.property.name : callee.name);

/** Whether a call stands on `editor.chain()` or `editor.commands`. */
function isCommand({ callee }) {
  for (let at = callee.object; at; at = at.type === "CallExpression" ? at.callee : at.object) {
    if (at.type === "MemberExpression" && at.property.name === "commands" && at.object.type !== "ThisExpression") return true;
    if (at.type === "CallExpression" && calledName(at) === "chain") return true;
    if (at.type === "ChainExpression") at = at.expression;
  }
  return false;
}

/** Whether what is dispatched is the state's own transaction with nothing but the cursor moved on it. */
function movesOnly(node) {
  for (let at = node; at; at = at.callee.object) {
    if (at.type === "MemberExpression") return at.property.name === "tr";
    if (at.type !== "CallExpression") return false;
    if (at.callee.type === "Identifier") return /^select[A-Z]/.test(at.callee.name);
    if (!MOVES_ONLY.has(calledName(at))) return false;
  }
  return false;
}

/**
 * The document, its fields and the editor's layout change through an action of lib/actions (docs/AGENT-PLAN.md §31), so that ⌘K and the
 * assistant can do what a button does, and one place says when it may be done.
 */
const editsRunActions = {
  meta: { type: "problem", schema: [], messages: { edit: "{{what}} changes the {{of}}: run an action from lib/actions, and add one there if none does this." } },
  create(context) {
    const report = (node, what, of) => context.report({ node, messageId: "edit", data: { what, of } });
    const inSession = (node) => node?.type === "Identifier" && node.name === "session";
    const OF_SESSION = { setField: "fields", setFields: "fields", takeFields: "fields", dispatchLayout: "layout" };
    /** A `.command(({ tr }) => …)` that only moves the cursor. */
    const commandMovesOnly = (write) => {
      const tr = write && context.sourceCode.getDeclaredVariables(write).find(({ name }) => name === "tr");
      return Boolean(tr) && tr.references.every(({ identifier: { parent }, identifier }) => parent.type === "MemberExpression" && parent.object === identifier && MOVES_ONLY.has(parent.property.name));
    };
    return {
      CallExpression(node) {
        const { callee } = node;
        if (callee.type !== "MemberExpression" || callee.computed) return;
        const name = callee.property.name;
        if (inSession(callee.object) && OF_SESSION[name]) report(callee.property, name, OF_SESSION[name]);
        else if (name === "dispatch" && (callee.object.property?.name ?? callee.object.name) === "view") {
          if (!movesOnly(node.arguments[0])) report(callee.property, "This transaction", "document");
        } else if (!KEEPS_TEXT.has(name) && name !== "chain" && isCommand(node) && !(name === "command" && commandMovesOnly(node.arguments[0]))) report(callee.property, name, "document");
      },
      Property(node) {
        if (node.parent.type !== "ObjectPattern") return;
        const name = node.key.name;
        if (name === "updateAttributes") report(node, name, "document");
        else if (name !== "dispatchLayout" && OF_SESSION[name] && inSession(node.parent.parent.init)) report(node, name, OF_SESSION[name]);
      },
    };
  },
};

/** Characters that stand for a drawing the site has: a cross, dots, chevrons, a triangle, a pencil, two sheets, a pair of arrows. */
const TYPED_ICON = /^(?:[✓✔✗×✕✖⋯…‹›▾▸▴◂✎⧉⤢⤡↑↓←→↩↪↻↺+＋−⋮⌕«»]|⋮⋮)$/;
/** Also refused where they stand in front of words, as the mark of a check or a step. */
const TYPED_MARK = /^[✓✔✕✖✗]$/;
const PRESSED = ["a", "button", "Link"];
const MARKS = ["em", "i", "span"];

const drawnIcons = {
  meta: { type: "suggestion", schema: [], messages: { typed: "“{{character}}” takes its size and weight from whatever font is there: use LineIcon, CloseIcon or StepMark." } },
  create(context) {
    return {
      JSXElement(node) {
        const { name } = node.openingElement.name;
        if (!PRESSED.includes(name) && !MARKS.includes(name)) return;
        const refused = PRESSED.includes(name) ? TYPED_ICON : TYPED_MARK;
        const said = node.children.filter((child) => child.type !== "JSXText" || child.value.trim() !== "");
        const only = said.length === 1 ? said[0] : null;
        const inBraces = only?.type === "JSXExpressionContainer" ? only.expression : null;
        const typed = [only?.type === "JSXText" ? only : null, ...(inBraces?.type === "ConditionalExpression" ? [inBraces.consequent, inBraces.alternate] : [inBraces])];
        const icon = typed.map((part) => (typeof part?.value === "string" ? part.value.trim() : "")).find((words) => refused.test(words));
        if (icon) context.report({ node, messageId: "typed", data: { character: icon } });
      },
    };
  },
};

/** An error line written by hand. Fifteen looks of the same line came from writing one wherever something could fail. */
const oneErrorLine = {
  meta: { type: "suggestion", schema: [], messages: { line: "An error line is an ErrorNote (components/ui/ErrorNote.tsx), which gives it its icon, colour and room for a button." } },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (!["em", "p", "small", "span"].includes(node.name.name)) return;
        if (node.attributes.some((attribute) => attribute.name?.name === "role" && attribute.value?.value === "alert")) context.report({ node, messageId: "line" });
      },
    };
  },
};

const plugin = { rules: { "one-error-line": oneErrorLine, "drawn-icons": drawnIcons, "edits-run-actions": editsRunActions, "no-copied-function": noCopiedFunction, "use-plural": usePlural } };

export default plugin;
