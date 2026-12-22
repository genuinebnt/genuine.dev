import { authed } from "./client";
import { BRIEF_KEY, EMPTY_BRIEF, type Brief } from "./extend";

/** Wire shapes of `GET /api/admin/screens` (backend `infra/screens.rs`): what the screenshot reviewer found, kept across runs. */
export type Severity = "error" | "warn" | "info";
export type FindingStatus = "open" | "fixed" | "not_a_bug";

export interface Example {
  shot?: string | null;
  box?: { x: number; y: number; width: number; height: number } | null;
  evidence?: Record<string, unknown> | null;
}

export interface ScreenFinding {
  cause: string;
  detector: string;
  severity: Severity;
  message: string;
  selector: string | null;
  /** `screen · theme · width` for every place it showed. */
  cells: string[];
  occurrences: number;
  example: Example | null;
  status: FindingStatus;
  first_run: number;
  last_run: number;
}

export interface ScreensRun {
  id: number;
  ran_at: string;
  target: string;
  pages: number;
  widths: number[];
  themes: string[];
  skipped: string[];
}

export interface ScreenRow {
  screen: string;
  error: number;
  warn: number;
  info: number;
}

export interface ScreensOverview {
  last_run: ScreensRun | null;
  findings: ScreenFinding[];
  screens: ScreenRow[];
}

export const adminScreens = async (): Promise<ScreensOverview> => (await authed("/api/admin/screens")).json();

export const adminDismissFinding = async (cause: string, dismissed: boolean): Promise<void> => {
  await authed("/api/admin/screens/dismiss", { method: "POST", body: JSON.stringify({ cause, dismissed }) });
};

/** The board's words for the reviewer's severities. */
export const SEVERITY_WORD: Record<Severity, string> = { error: "serious", warn: "minor", info: "note" };
export const SEVERITY_TONE: Record<Severity, "b" | "w" | ""> = { error: "b", warn: "w", info: "" };

export interface Cell {
  screen: string;
  theme: string | null;
  width: number | null;
}

/** `Library · dark · 390` → its parts; a cell with no theme or width (the stylesheet scan) has only a screen. */
export function parseCell(cell: string): Cell {
  const [screen = cell, theme, width] = cell.split(" · ");
  const parsed = Number(width);
  return { screen, theme: theme ?? null, width: Number.isFinite(parsed) && width !== undefined ? parsed : null };
}

export interface Filter {
  /** `serious` shows open errors only, `fixed` and `dismissed` those with that status, `all` the open ones. */
  view: "all" | "serious" | "fixed" | "dismissed";
  width: number | null;
  theme: string | null;
  screen: string | null;
}

export const NO_FILTER: Filter = { view: "all", width: null, theme: null, screen: null };

/** The findings the filter shows. A finding stays when any one place it showed matches every chosen size, theme and screen. */
export function filterFindings(findings: ScreenFinding[], filter: Filter): ScreenFinding[] {
  return findings.filter((finding) => {
    const wanted: FindingStatus = filter.view === "fixed" ? "fixed" : filter.view === "dismissed" ? "not_a_bug" : "open";
    if (finding.status !== wanted) return false;
    if (filter.view === "serious" && finding.severity !== "error") return false;
    if (filter.width === null && filter.theme === null && filter.screen === null) return true;
    return finding.cells.some((cell) => {
      const parts = parseCell(cell);
      return (filter.width === null || parts.width === filter.width) && (filter.theme === null || parts.theme === filter.theme) && (filter.screen === null || parts.screen === filter.screen);
    });
  });
}

/** Open findings the last run found for the first time. */
export function newSinceLastRun(findings: ScreenFinding[], run: ScreensRun | null): ScreenFinding[] {
  return run ? findings.filter((finding) => finding.status === "open" && finding.first_run === run.id) : [];
}

export interface Counts {
  open: number;
  serious: number;
  fixed: number;
  dismissed: number;
}

export function countFindings(findings: ScreenFinding[]): Counts {
  const open = findings.filter((finding) => finding.status === "open");
  return { open: open.length, serious: open.filter((finding) => finding.severity === "error").length, fixed: findings.filter((finding) => finding.status === "fixed").length, dismissed: findings.filter((finding) => finding.status === "not_a_bug").length };
}

/** The sizes and themes the findings carry, for the filter chips. */
export function chipsFor(findings: ScreenFinding[]): { widths: number[]; themes: string[] } {
  const widths = new Set<number>();
  const themes = new Set<string>();
  for (const finding of findings) {
    for (const cell of finding.cells) {
      const parts = parseCell(cell);
      if (parts.width !== null) widths.add(parts.width);
      if (parts.theme !== null) themes.add(parts.theme);
    }
  }
  return { widths: [...widths].sort((a, b) => a - b), themes: [...themes].sort() };
}

/** What each detector means for a person, as the board's "likely cause" line; nothing a model guessed. */
const MEANING: Record<string, string> = {
  "horizontal-overflow": "Something is wider than the screen, so the page scrolls sideways. Look for a fixed width or a nowrap row.",
  "outside-viewport": "An element sits partly or fully off the screen's edge.",
  "clipped-text": "Text is cut off by its box. Look for a fixed width on the element; the board's box fits its content.",
  "collapsed-box": "A box has no height or width though it has content.",
  overlap: "Two things draw over each other.",
  "hit-area-overlap": "Two tap targets overlap, so a tap could land on the wrong one.",
  "tight-padding": "Content touches the edge of its box.",
  misaligned: "Items that should line up are off by a few pixels.",
  "loose-gap": "A gap is far larger than its neighbours.",
  "empty-band": "A large empty stripe between sections.",
  "tap-target": "A control is smaller than a finger needs; the bar is 44 px on a phone.",
  "missing-label": "A control has no name a screen reader can read.",
  "missing-alt": "An image has no alternative text. A content fix: it becomes an editor proposal, not a code change.",
  contrast: "Text is too faint against its background for the target ratio.",
  "console-error": "The page logged an error while loading.",
  "failed-request": "A request the page made failed.",
  "layout-shift": "The page moved while it loaded.",
  "duplicate-class": "The same class is defined twice in the styles.",
  "raw-colour": "A colour is written outside the token file.",
  "spills-box": "Something is drawn past the border of its card or control.",
  "cut-off": "A control or panel is partly hidden and nothing scrolls to it.",
  "wrapped-row": "A button or a short row of controls broke onto a second line on a wide screen.",
  "highlight-mismatch": "The highlight of a segmented control does not sit under the selected option.",
  crammed: "Text sits hard against a control it does not belong to.",
  "sticky-collision": "Content reaches into a sticky column and collides with it on scroll.",
};

export const meaning = (detector: string): string => MEANING[detector] ?? "Found by a fixed check; the evidence shows what it measured.";

/** Findings that are about content, not code: they belong in the editor, not in a change brief. */
export const isContentFinding = (finding: ScreenFinding): boolean => finding.detector === "missing-alt";

/** The measured values a detector kept, as `name: value` lines. */
export function evidenceLines(finding: ScreenFinding): string[] {
  const evidence = finding.example?.evidence ?? {};
  return Object.entries(evidence)
    .filter(([, value]) => value !== null && value !== undefined && typeof value !== "object")
    .map(([key, value]) => `${key.replace(/_/g, " ")}: ${String(value)}`);
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const PURPOSE_LIMIT = 200;

/** The change brief "Prepare a fix" writes (board A8 rung 7): the finding as the contract, and the detector as the test. */
export function briefFor(finding: ScreenFinding): Brief {
  const screens = [...new Set(finding.cells.map((cell) => parseCell(cell).screen))];
  const board = screens.length === 1 && screens[0] !== "styles" ? `docs/redesign/${screens[0]}.dc.html` : "";
  const where = finding.cells.slice(0, 6).join("; ");
  const purpose = `Fix: ${finding.message}`;
  return {
    ...EMPTY_BRIEF,
    kind: "screen",
    name: `fix-${slug(finding.detector)}-${slug(screens[0] ?? "screen")}`,
    purpose: purpose.length > PURPOSE_LIMIT ? `${purpose.slice(0, PURPOSE_LIMIT - 1)}…` : purpose,
    contract: [`Found by the ${finding.detector} detector at ${finding.selector ?? "the page"}.`, ...evidenceLines(finding), `Seen on: ${where}${finding.cells.length > 6 ? ` and ${finding.cells.length - 6} more` : ""}.`].join("\n"),
    board,
    tests: [`The ${finding.detector} detector reports nothing for ${finding.selector ?? "this element"} on ${where}.`],
    safety: "Styles and markup of the named screen only; no change to behaviour, data or other screens.",
  };
}

/** Puts the brief where the Extend page's form reads it. */
export function saveBriefDraft(brief: Brief): void {
  localStorage.setItem(BRIEF_KEY, JSON.stringify(brief));
}
