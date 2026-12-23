/**
 * Which stylesheet file styles which selector. Two files styling the same selector, in the same `@media` context, is how
 * one component's card silently restyles another's (a new AI-tab card reused `.ed-ws .ed-fold`, the class of every
 * Document-tab section, and every section header broke). Used by the Stylelint rule `genuine/one-file-per-selector`
 * and by the review run's duplicate-class findings, so both judge by the same parse.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import scss from "postcss-scss";

/** Splits a selector list at top-level commas, leaving the commas inside `:is(a, b)` alone. */
function selectorList(selector) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    if (selector[i] === "(") depth++;
    else if (selector[i] === ")") depth--;
    else if (selector[i] === "," && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts.map((part) => part.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** The full selectors a nested rule stands for, or null for blocks that are not selectors (keyframe steps, mixins). */
export function resolvedSelectors(rule) {
  const chain = [];
  const context = [];
  for (let node = rule; node && node.type !== "root"; node = node.parent) {
    if (node.type === "rule") chain.unshift(selectorList(node.selector));
    else if (node.type === "atrule") {
      if (/^(-\w+-)?keyframes$|^(mixin|function|font-face|each|for|while|if|else)$/.test(node.name)) return null;
      context.unshift(`@${node.name} ${node.params}`.replace(/\s+/g, " ").trim());
    } else return null;
  }
  let selectors = [""];
  for (const level of chain) {
    selectors = selectors.flatMap((parent) =>
      level.map((part) => (part.includes("&") ? part.replaceAll("&", parent) : parent ? `${parent} ${part}` : part)),
    );
  }
  return { context: context.join(" "), selectors };
}

/** `selector` + at-rule context -> the declarations each file gives it. `files` is `[{ name, text }]`. */
export function indexSelectors(files) {
  const index = new Map();
  for (const { name, text } of files) {
    scss.parse(text, { from: name }).walkRules((rule) => {
      // Placeholder and interpolated selectors have no fixed name to clash on.
      if (rule.selector.includes("#{") || rule.selector.startsWith("%")) return;
      const own = rule.nodes.filter((node) => node.type === "decl" && !node.prop.startsWith("$") && !node.prop.startsWith("--"));
      if (own.length === 0) return;
      const resolved = resolvedSelectors(rule);
      if (!resolved) return;
      for (const selector of resolved.selectors) {
        const key = `${resolved.context}|${selector}`;
        const entry = index.get(key) ?? { context: resolved.context, selector, definitions: [] };
        entry.definitions.push({ file: name, line: rule.source.start.line, declarations: new Map(own.map((node) => [node.prop, node.value])) });
        index.set(key, entry);
      }
    });
  }
  return index;
}

/** Selectors with a class in them that two files give the same property different values: the later file silently wins. */
export function clashes(files) {
  const found = [];
  for (const { context, selector, definitions } of indexSelectors(files).values()) {
    if (!selector.includes(".") || new Set(definitions.map((definition) => definition.file)).size < 2) continue;
    const properties = new Map();
    for (const definition of definitions) {
      for (const [property, value] of definition.declarations) {
        const seen = properties.get(property) ?? new Map();
        seen.set(definition.file, value);
        properties.set(property, seen);
      }
    }
    const conflicting = [...properties].filter(([, byFile]) => new Set(byFile.values()).size > 1).map(([property]) => property);
    if (conflicting.length) found.push({ context, selector, properties: conflicting, definitions });
  }
  return found;
}

/** The classes on the element a selector styles: those of its last compound, outside `:has(…)`, `:not(…)` and `[…]`. */
function subjectClasses(selector) {
  let bare = selector.replace(/\[[^\]]*\]/g, "");
  while (/\([^()]*\)/.test(bare)) bare = bare.replace(/\([^()]*\)/g, "");
  const subject = bare.split(/\s*[\s>+~]\s*/).at(-1);
  return [...subject.matchAll(/\.([\w-]+)/g)].map((match) => match[1]);
}

/**
 * Classes one stylesheet styles page-wide (a rule for `.name` alone) while another styles its own element of that name,
 * which the page-wide rule reaches too (the Author tools grid `.at` also laid out every time in the assistant's Recent
 * list, and the "Show more" button's dashed frame was drawn round a list of posts). One entry per file and class.
 *
 * `kits` are the files of shared parts, whose classes others may restyle in place but not declare again; `layers` are
 * written over everything else and are left out; `adjusted` names the classes where both files mean the same component.
 */
export function pageWideClasses(files, { kits = [], layers = [], adjusted = [] } = {}) {
  const owners = new Map();
  const users = new Map();
  const add = (map, key, make) => map.get(key) ?? map.set(key, make()).get(key);
  for (const { selector, definitions } of indexSelectors(files.filter((file) => !layers.includes(file.name))).values()) {
    const alone = selector.match(/^\.([\w-]+)$/)?.[1];
    for (const { file, line } of definitions) {
      if (alone) add(owners, alone, () => new Set()).add(file);
      const kit = kits.includes(file);
      for (const name of kit ? [] : subjectClasses(selector)) {
        const byFile = add(users, name, () => new Map());
        const seen = byFile.get(file);
        byFile.set(file, { line: Math.min(line, seen?.line ?? line), declares: seen?.declares || name === alone });
      }
    }
  }
  return [...owners].filter(([name]) => !adjusted.includes(name)).flatMap(([name, owning]) =>
    [...(users.get(name) ?? [])].flatMap(([file, { line, declares }]) => {
      const others = [...owning].filter((owner) => owner !== file);
      // A kit part restyled in place is what the kit is for; declaring its class a second time is not.
      const clash = others.some((owner) => kits.includes(owner)) ? declares : others.length > 0;
      return clash ? [{ name, file, line, owners: others }] : [];
    }),
  );
}

/** Declarations from this many on are a component drawn a second time, not two parts that happen to agree. */
export const COPIED_DECLARATIONS = 7;

/**
 * Rules whose own declarations another rule has too, all of them and no others, and animations of the same name or the same
 * steps: a change to one copy leaves the others behind (the site had 13 ways to hide text for a screen reader, and two
 * animations named `ag-ring`, of which the later one won). One entry per copy, with the place of the first.
 */
export function copiedBlocks(files) {
  const seen = new Map();
  const found = [];
  const visit = (key, place) => {
    const first = seen.get(key);
    if (first) found.push({ ...place, first: `${first.file}:${first.line}` });
    else seen.set(key, place);
  };
  const plain = (text) => text.replace(/\s+/g, " ").trim();
  for (const { name: file, text } of files) {
    scss.parse(text, { from: file }).walk((node) => {
      const place = { file, line: node.source?.start.line };
      if (node.type === "atrule" && node.name === "keyframes") {
        visit(`name ${node.params}`, { ...place, what: `@keyframes ${node.params}` });
        visit(`steps ${plain(node.nodes.filter((step) => step.type === "rule").join(" "))}`, { ...place, what: `@keyframes ${node.params}` });
        return;
      }
      if (node.type !== "rule" || !resolvedSelectors(node)) return;
      const own = node.nodes.filter((child) => child.type === "decl").map((child) => `${child.prop}: ${plain(child.value)}`);
      if (own.length >= COPIED_DECLARATIONS) visit(own.sort().join("; "), { ...place, what: plain(node.selector) });
    });
  }
  return found;
}

export function readStyles(directory) {
  return readdirSync(directory)
    .filter((name) => name.endsWith(".scss"))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(directory, name), "utf8") }));
}
