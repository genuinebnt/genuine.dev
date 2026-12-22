/**
 * The findings format shared by every review detector (docs/AGENT-PLAN.md §55), so a model-free CI run, the
 * vision step and the Screens page all read the same JSON.
 *
 * A finding is one problem on one screen. Findings that come from the same root cause (one wrong class showing
 * on six screens) are grouped, so a fix is judged by its group, not by a wall of repeats.
 */

export const FORMAT_VERSION = 1;
export const SEVERITIES = ["error", "warn", "info"];

/** Every detector the library has, so a typo in a finding is caught instead of silently grouped apart. */
export const DETECTORS = [
  "horizontal-overflow",
  "outside-viewport",
  "clipped-text",
  "collapsed-box",
  "overlap",
  "hit-area-overlap",
  "tight-padding",
  "misaligned",
  "loose-gap",
  "empty-band",
  "tap-target",
  "missing-label",
  "missing-alt",
  "contrast",
  "console-error",
  "failed-request",
  "layout-shift",
  "spills-box",
  "cut-off",
  "wrapped-row",
  "highlight-mismatch",
  "crammed",
  "sticky-collision",
  "duplicate-class",
  "raw-colour",
];

/**
 * Stable shape of a selector with the parts that differ between screens removed (positions, ids, generated
 * suffixes), so the same element on two screens gets the same cause.
 */
export function causeSelector(selector) {
  return (selector ?? "")
    .replace(/:nth-(?:child|of-type)\(\d+\)/g, "")
    .replace(/#[\w-]+/g, "")
    .replace(/[-_][a-z0-9]{5,}\b/g, (part) => (/\d/.test(part) ? "" : part))
    .trim();
}

/** What a detector says went wrong, plus where. Throws on a malformed finding so detector bugs surface in the run. */
export function makeFinding(raw) {
  if (!DETECTORS.includes(raw.detector)) throw new Error(`unknown detector "${raw.detector}"`);
  if (!SEVERITIES.includes(raw.severity)) throw new Error(`unknown severity "${raw.severity}"`);
  if (!raw.message) throw new Error(`finding from ${raw.detector} has no message`);
  return {
    detector: raw.detector,
    severity: raw.severity,
    message: raw.message,
    screen: raw.screen ?? null,
    route: raw.route ?? null,
    theme: raw.theme ?? null,
    viewport: raw.viewport ?? null,
    selector: raw.selector ?? null,
    box: raw.box ?? null,
    evidence: raw.evidence ?? {},
    shot: raw.shot ?? null,
    cause: `${raw.detector}:${causeSelector(raw.selector) || raw.cause || raw.message}`,
  };
}

const RANK = { error: 0, warn: 1, info: 2 };

/** One group per root cause, worst severity first, each listing the screens it shows on. */
export function groupByCause(findings) {
  const groups = new Map();
  for (const finding of findings) {
    const group = groups.get(finding.cause) ?? {
      cause: finding.cause,
      detector: finding.detector,
      severity: finding.severity,
      message: finding.message,
      selector: finding.selector,
      count: 0,
      screens: [],
      examples: [],
    };
    group.count += 1;
    if (RANK[finding.severity] < RANK[group.severity]) group.severity = finding.severity;
    const where = [finding.screen, finding.theme, finding.viewport].filter(Boolean).join(" · ");
    if (where && !group.screens.includes(where)) group.screens.push(where);
    if (group.examples.length < 3) group.examples.push({ shot: finding.shot, box: finding.box, evidence: finding.evidence });
    groups.set(finding.cause, group);
  }
  return [...groups.values()].sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.count - a.count || a.cause.localeCompare(b.cause));
}

export function buildReport(findings, run) {
  return { version: FORMAT_VERSION, run, summary: summarise(findings), groups: groupByCause(findings), findings };
}

function summarise(findings) {
  const counts = Object.fromEntries(SEVERITIES.map((severity) => [severity, 0]));
  for (const finding of findings) counts[finding.severity] += 1;
  return counts;
}
