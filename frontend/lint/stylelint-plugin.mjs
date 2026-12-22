/**
 * The stylesheet rules of docs/UI-GUIDELINES.md that Stylelint has no built-in for. Each one is the cause of a layout
 * bug this site has had.
 */
import stylelint from "stylelint";
import { dirname } from "node:path";
import { clashes, readStyles } from "./selectorIndex.mjs";

const { createPlugin, utils } = stylelint;

const clashesByDirectory = new Map();
function clashesIn(directory) {
  if (!clashesByDirectory.has(directory)) clashesByDirectory.set(directory, clashes(readStyles(directory)));
  return clashesByDirectory.get(directory);
}

function rule(name, message, check) {
  const ruleName = `genuine/${name}`;
  const messages = utils.ruleMessages(ruleName, { rejected: message });
  const plugin = (primary) => (root, result) => {
    if (!utils.validateOptions(result, ruleName, { actual: primary })) return;
    check(root, (node, ...details) => utils.report({ ruleName, result, node, message: messages.rejected(...details) }));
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

const gridTrackCanShrink = rule(
  "grid-track-can-shrink",
  (value) => `"${value}": a bare fr column never gets narrower than its content and pushes it out of the card; write minmax(0, 1fr)`,
  (root, report) => {
    root.walkDecls(/^grid(-template(-columns)?|-auto-columns)?$/, (decl) => {
      if (/(^|[\s(,/])\d*\.?\d+fr\b/.test(withoutMinmax(decl.value))) report(decl, decl.value);
    });
  },
);

const plugins = [oneFilePerSelector, gridTrackCanShrink];

export default plugins;
