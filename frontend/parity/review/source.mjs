/**
 * Source detectors (docs/AGENT-PLAN.md §55): problems visible in the stylesheets without rendering anything.
 *
 *  - duplicate-class: a plain `.class` rule defined in two files that gives the same property two different
 *    values. This is the clash that once made a board textarea 250 px tall: whichever file loads last wins,
 *    and the other file's author never knew.
 *  - raw-colour: a hex or rgb() colour written outside the token files, which the themes cannot change.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Files that are allowed to hold raw colours: they are where the tokens are defined. */
const TOKEN_FILES = new Set(["_tokens.scss"]);
/** Fixed-hex accents are a product feature (per-topic colours), not a mistake. */
const COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\brgba?\([^)]*\)/g;

/** Comments out of the way, keeping line numbers. */
function blankComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/[^\n]*/g, (all, lead) => lead + " ".repeat(all.length - lead.length));
}

/** Rules at nesting depth 0 only: a rule inside @media or a parent selector is a deliberate override. */
export function topLevelRules(text) {
  const source = blankComments(text);
  const rules = [];
  let depth = 0;
  let start = 0;
  let selector = "";
  let bodyStart = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "{") {
      if (depth === 0) {
        selector = source.slice(start, i).trim();
        bodyStart = i + 1;
      }
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0) {
        const body = source.slice(bodyStart, i);
        const hasNested = body.includes("{");
        if (!selector.startsWith("@") && !hasNested) {
          rules.push({ selector, declarations: declarationsOf(body), line: source.slice(0, start).split("\n").length + (source.slice(start, bodyStart).match(/^\s*/)?.[0].split("\n").length - 1 || 0) });
        }
        start = i + 1;
      }
    } else if (char === ";" && depth === 0) {
      start = i + 1;
    }
  }
  return rules;
}

function declarationsOf(body) {
  const declarations = new Map();
  for (const part of body.split(";")) {
    const at = part.indexOf(":");
    if (at < 0) continue;
    const property = part.slice(0, at).trim();
    if (property && !property.startsWith("--") && /^[a-z-]+$/.test(property)) declarations.set(property, part.slice(at + 1).trim());
  }
  return declarations;
}

/** Properties a clash is allowed on: they are meant to be set again by a later, more specific file. */
const SKIPPED_PROPERTIES = new Set(["transition", "animation", "will-change"]);

export function duplicateClassFindings(files) {
  const bySelector = new Map();
  for (const { name, text } of files) {
    for (const rule of topLevelRules(text)) {
      if (!/^\.[\w-]+$/.test(rule.selector)) continue;
      const list = bySelector.get(rule.selector) ?? [];
      list.push({ file: name, ...rule });
      bySelector.set(rule.selector, list);
    }
  }
  const findings = [];
  for (const [selector, definitions] of bySelector) {
    const files = new Set(definitions.map((definition) => definition.file));
    if (files.size < 2) continue;
    const values = new Map();
    for (const definition of definitions) {
      for (const [property, value] of definition.declarations) {
        if (SKIPPED_PROPERTIES.has(property)) continue;
        const seen = values.get(property) ?? [];
        seen.push({ file: definition.file, line: definition.line, value });
        values.set(property, seen);
      }
    }
    for (const [property, seen] of values) {
      const distinct = new Set(seen.filter((entry, at) => seen.findIndex((other) => other.file === entry.file) === at).map((entry) => entry.value));
      if (new Set(seen.map((entry) => entry.file)).size < 2 || distinct.size < 2) continue;
      findings.push({
        detector: "duplicate-class",
        severity: "warn",
        selector,
        message: `${selector} sets ${property} differently in ${[...new Set(seen.map((entry) => entry.file))].join(" and ")}`,
        evidence: { property, definitions: seen },
      });
    }
  }
  return findings;
}

export function rawColourFindings(files) {
  const findings = [];
  for (const { name, text } of files) {
    if (TOKEN_FILES.has(name)) continue;
    const lines = blankComments(text).split("\n");
    lines.forEach((line, index) => {
      // A custom property being defined is a token of its own; a gradient stop or border written raw is the problem.
      const matches = line.replace(/--[\w-]+\s*:[^;}]*/g, "").match(COLOUR);
      if (matches) {
        findings.push({
          detector: "raw-colour",
          severity: "info",
          selector: name,
          message: `${name}:${index + 1} writes ${matches.join(", ")} instead of a token`,
          evidence: { file: name, line: index + 1, colours: matches },
        });
      }
    });
  }
  return findings;
}

export function readStyles(directory) {
  return readdirSync(directory)
    .filter((name) => name.endsWith(".scss"))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(directory, name), "utf8") }));
}

export function sourceFindings(directory) {
  const files = readStyles(directory);
  return [...duplicateClassFindings(files), ...rawColourFindings(files)];
}
