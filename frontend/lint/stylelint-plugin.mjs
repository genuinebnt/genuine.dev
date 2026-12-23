/**
 * The stylesheet rules of docs/UI-GUIDELINES.md that Stylelint has no built-in for. Each one is the cause of a layout
 * bug this site has had.
 */
import stylelint from "stylelint";
import { dirname } from "node:path";
import { clashes, copiedBlocks, pageWideClasses, readStyles } from "./selectorIndex.mjs";

const { createPlugin, utils } = stylelint;

const clashesByDirectory = new Map();
function clashesIn(directory) {
  if (!clashesByDirectory.has(directory)) clashesByDirectory.set(directory, clashes(readStyles(directory)));
  return clashesByDirectory.get(directory);
}

const pageWideByDirectory = new Map();
function pageWideIn(directory, options) {
  if (!pageWideByDirectory.has(directory)) pageWideByDirectory.set(directory, pageWideClasses(readStyles(directory), options));
  return pageWideByDirectory.get(directory);
}

const copiesByDirectory = new Map();
function copiesIn(directory) {
  if (!copiesByDirectory.has(directory)) copiesByDirectory.set(directory, copiedBlocks(readStyles(directory)));
  return copiesByDirectory.get(directory);
}

function rule(name, message, check) {
  const ruleName = `genuine/${name}`;
  const messages = utils.ruleMessages(ruleName, { rejected: message });
  const plugin = (primary, options) => (root, result) => {
    if (!utils.validateOptions(result, ruleName, { actual: primary })) return;
    check(root, (node, ...details) => utils.report({ ruleName, result, node, message: messages.rejected(...details) }), options);
  };
  Object.assign(plugin, { ruleName, messages });
  return createPlugin(ruleName, plugin);
}

const oneFilePerSelector = rule(
  "one-file-per-selector",
  (selector, properties, others) => `"${selector}" also sets ${properties} in ${others}: one component owns a class, so rename one`,
  (root, report) => {
    const path = root.source?.input.file;
    if (!path) return;
    const file = path.slice(dirname(path).length + 1);
    for (const clash of clashesIn(dirname(path))) {
      const own = clash.definitions.find((definition) => definition.file === file);
      if (!own) continue;
      const others = [...new Set(clash.definitions.map((definition) => definition.file).filter((name) => name !== file))];
      root.walkRules((node) => {
        if (node.source.start.line === own.line) report(node, clash.selector, clash.properties.join(", "), others.join(", "));
      });
    }
  },
);

const pageWideClass = rule(
  "page-wide-class",
  (name, owners) => `".${name}" is styled page-wide in ${owners}, which reaches this element too: rename one of them`,
  (root, report, options) => {
    const path = root.source?.input.file;
    if (!path) return;
    const file = path.slice(dirname(path).length + 1);
    for (const found of pageWideIn(dirname(path), options)) {
      if (found.file !== file) continue;
      let reported = false;
      root.walkRules((node) => {
        if (reported || node.source.start.line !== found.line) return;
        reported = true;
        report(node, found.name, found.owners.join(", "));
      });
    }
  },
);

/** Takes every `minmax(…)` out of a value, so what is left are the tracks that may not shrink. */
function withoutMinmax(value) {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    if (!value.startsWith("minmax(", i)) {
      out += value[i];
      continue;
    }
    let depth = 0;
    for (i += "minmax".length; i < value.length; i++) {
      if (value[i] === "(") depth++;
      else if (value[i] === ")" && --depth === 0) break;
    }
  }
  return out;
}

/** The column half of a `grid` or `grid-template` shorthand: what follows the `/` that is not inside brackets. */
function columnsOfShorthand(value) {
  let depth = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    else if (value[i] === ")") depth--;
    else if (value[i] === "/" && depth === 0) return value.slice(i + 1);
  }
  return "";
}

const gridTrackCanShrink = rule(
  "grid-track-can-shrink",
  (value) => `"${value}": a bare fr column never gets narrower than its content and pushes it out of the card; write minmax(0, 1fr)`,
  (root, report) => {
    root.walkDecls(/^grid(-template(-columns)?|-auto-columns)?$/, (decl) => {
      // A bare fr row is fine: rows have no width to push out of.
      const columns = decl.prop === "grid" || decl.prop === "grid-template" ? columnsOfShorthand(decl.value) : decl.value;
      if (/(^|[\s(,/])\d*\.?\d+fr\b/.test(withoutMinmax(columns))) report(decl, decl.value);
    });
  },
);

const containerQueryVariables = rule(
  "container-query-variables",
  (params) => `"@container ${params}": Sass leaves a bare variable here as text, so the query never matches; write #{$name}`,
  (root, report) => {
    root.walkAtRules("container", (atRule) => {
      if (atRule.params.replace(/#\{[^}]*\}/g, "").includes("$")) report(atRule, atRule.params);
    });
  },
);

const noCopiedBlock = rule(
  "no-copied-block",
  (what, first) => `"${what}" is a copy of ${first}: use that class, or make a mixin in _tokens.scss (an animation goes in _motion.scss)`,
  (root, report) => {
    const path = root.source?.input.file;
    if (!path) return;
    const file = path.slice(dirname(path).length + 1);
    const own = new Map(copiesIn(dirname(path)).filter((copy) => copy.file === file).map((copy) => [copy.line, copy]));
    if (own.size === 0) return;
    root.walk((node) => {
      const copy = own.get(node.source?.start.line);
      if (!copy || (node.type !== "rule" && node.name !== "keyframes")) return;
      own.delete(copy.line);
      report(node, copy.what, copy.first);
    });
  },
);

const plugins = [oneFilePerSelector, pageWideClass, gridTrackCanShrink, containerQueryVariables, noCopiedBlock];

export default plugins;
