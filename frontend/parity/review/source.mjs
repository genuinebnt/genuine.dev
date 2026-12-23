/**
 * Source detectors (docs/AGENT-PLAN.md §55): problems visible in the stylesheets without rendering anything.
 *
 *  - duplicate-class: a selector styled in two files with different values for one property. This is the clash
 *    that once made a board textarea 250 px tall: whichever file loads last wins, and the other file's author
 *    never knew. The parse is shared with the Stylelint rule (lint/selectorIndex.mjs).
 *  - raw-colour: a hex or rgb() colour written outside the token files, which the themes cannot change.
 */
import { clashes, readStyles } from "../../lint/selectorIndex.mjs";

/** Files that are allowed to hold raw colours: they are where the tokens are defined. */
const TOKEN_FILES = new Set(["_tokens.scss", "_theme.scss"]);
/** Fixed-hex accents are a product feature (per-topic colours), not a mistake. */
const COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\brgba?\([^)]*\)/g;

/** Comments out of the way, keeping line numbers. */
function blankComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/[^\n]*/g, (all, lead) => lead + " ".repeat(all.length - lead.length));
}

export function duplicateClassFindings(files) {
  return clashes(files).map(({ context, selector, properties, definitions }) => {
    const where = [...new Set(definitions.map((definition) => definition.file))];
    return {
      detector: "duplicate-class",
      severity: "warn",
      selector,
      message: `${selector}${context ? ` (${context})` : ""} sets ${properties.join(", ")} differently in ${where.join(" and ")}`,
      evidence: { properties: properties.join(", "), definitions: definitions.map(({ file, line }) => ({ file, line })) },
    };
  });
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

export function sourceFindings(directory) {
  const files = readStyles(directory);
  return [...duplicateClassFindings(files), ...rawColourFindings(files)];
}
