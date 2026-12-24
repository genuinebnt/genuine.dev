import { plural } from "../../plural";

/**
 * What the presence banner says in each state and what is announced, from the board "Assistant: motion and presence"
 * (docs/redesign/AgentMotion.dc.html). Pure, so every state can be tested without a screen.
 */

export type Phase =
  | { kind: "working"; changes: number; doing: string; batch?: number }
  | { kind: "paused"; by: "you" | "typing" | "budget"; changes: number; queued: number; where?: string }
  | { kind: "stopped"; changes: number }
  | { kind: "ruled"; changes: number; why: string }
  | { kind: "done"; changes: number; cost: string }
  | { kind: "undoing"; run: number; at: number; of: number }
  | { kind: "undone"; run: number; changes: number }
  | { kind: "partial"; run: number; done: number; of: number; kept?: { block: number }; why: string };

export type Press = "pause" | "resume" | "stop" | "undo" | "redo" | "review" | "why" | "show" | "dismiss";

export type Banner = {
  dot: "run" | "paused" | "done" | "stopped";
  head: string;
  detail: string;
  buttons: { press: Press; label: string; bad?: boolean }[];
};

const STOP = { press: "stop", label: "Stop", bad: true } as const;
const UNDO = { press: "undo", label: "Undo run" } as const;
const REDO = { press: "redo", label: "Redo run" } as const;
const REVIEW = { press: "review", label: "Review" } as const;
const DISMISS = { press: "dismiss", label: "Dismiss" } as const;

/** Undo run appears once this run has changed something. */
const undoIf = (changes: number) => (changes > 0 ? [UNDO] : []);

export function bannerOf(phase: Phase): Banner {
  switch (phase.kind) {
    case "working":
      return {
        dot: "run",
        head: phase.batch ? `Applying ${plural(phase.batch, "change")}` : phase.changes > 0 ? "Assistant is editing" : "Assistant is working",
        detail: phase.batch ? "one highlight" : phase.doing,
        buttons: [{ press: "pause", label: "Pause" }, STOP, ...undoIf(phase.changes)],
      };
    case "paused": {
      const after = phase.queued > 0 ? `after ${phase.changes} of ${plural(phase.changes + phase.queued, "change")}` : phase.changes > 0 ? `after ${plural(phase.changes, "change")}` : "before any change";
      const detail = phase.by === "typing" ? `you are typing in ${phase.where ?? "that block"}` : phase.by === "budget" ? "this month's AI budget is spent" : after;
      return { dot: "paused", head: "Paused", detail, buttons: [...(phase.by === "budget" ? [] : [{ press: "resume", label: "Resume" } as const]), STOP, ...undoIf(phase.changes)] };
    }
    case "stopped":
      return { dot: "stopped", head: "Stopped", detail: `${plural(phase.changes, "change")} kept`, buttons: [REVIEW, ...undoIf(phase.changes), DISMISS] };
    case "ruled":
      return { dot: "stopped", head: "Stopped", detail: phase.why, buttons: [{ press: "why", label: "See why" }, ...undoIf(phase.changes), DISMISS] };
    case "done":
      return { dot: "done", head: "Done", detail: `${plural(phase.changes, "change")}, ${phase.cost}`, buttons: [REVIEW, ...undoIf(phase.changes), DISMISS] };
    case "undoing":
      return { dot: "paused", head: `Undoing run ${phase.run}`, detail: `${phase.at} of ${phase.of}`, buttons: [] };
    case "undone":
      return { dot: "stopped", head: `Run ${phase.run} undone`, detail: `${plural(phase.changes, "change")} put back`, buttons: [REDO, DISMISS] };
    case "partial": {
      const kept = phase.kept ? `kept ¶ ${phase.kept.block}, you edited it` : phase.why;
      const show = phase.kept ? [{ press: "show" as const, label: `Show ¶ ${phase.kept.block}` }] : [];
      return { dot: "paused", head: `Undid ${phase.done} of ${phase.of}`, detail: kept, buttons: [...show, REDO, DISMISS] };
    }
  }
}

/** Said once when the banner enters a state; never per token or per step label. */
export function announcementOf(phase: Phase): string {
  switch (phase.kind) {
    case "working":
      return phase.batch ? `Applying ${plural(phase.batch, "change")}.` : `Assistant started: ${phase.doing.charAt(0).toLowerCase()}${phase.doing.slice(1)}.`;
    case "paused":
      if (phase.by === "typing") return "Paused. You are editing the paragraph.";
      return phase.by === "budget" ? "Paused. This month's AI budget is spent." : `Paused after ${phase.queued > 0 ? `${phase.changes} of ${plural(phase.changes + phase.queued, "change")}` : plural(phase.changes, "change")}.`;
    case "stopped":
      return `Stopped. ${plural(phase.changes, "change")} ${phase.changes === 1 ? "is" : "are"} kept.`;
    case "ruled":
      return `Stopped: ${phase.why}.`;
    case "done":
      return `Done. ${plural(phase.changes, "change")}.`;
    case "undoing":
      return `Undoing run ${phase.run}.`;
    case "undone":
      return `Run ${phase.run} undone. ${plural(phase.changes, "change")} put back.`;
    case "partial":
      return phase.kept ? `Undid ${phase.done} of ${phase.of}. Paragraph ${phase.kept.block} kept because you edited it.` : `Undid ${phase.done} of ${phase.of}. ${phase.why}`;
  }
}

/** What a running call is doing, as the banner says it; null leaves it to the run card's words. */
export function doingWords(call: { tool: string; args?: unknown }): string | null {
  const args = (call.args ?? {}) as { panel?: unknown; view?: unknown; on?: unknown; heading?: unknown };
  const turned = args.on === false ? "off" : "on";
  switch (call.tool) {
    case "docs.get":
    case "docs.rendered":
      return "Reading your draft";
    case "docs.append_text":
      return "Writing in your draft";
    case "docs.replace_text":
      return "Changing your draft";
    case "ui.snapshot":
      return "Looking at the screen";
    case "ui.open_panel": {
      const panel = typeof args.panel === "string" ? args.panel : "a panel";
      return `Opening ${panel === "ai" ? "AI" : panel === "a panel" ? panel : panel.charAt(0).toUpperCase() + panel.slice(1)}`;
    }
    case "ui.close_panels":
      return "Closing the panels";
    case "ui.set_view":
      return args.view === "markdown" ? "Switching to Markdown" : "Switching to the visual page";
    case "ui.set_preview":
      return args.on === false ? "Closing the preview" : "Opening the preview";
    case "ui.set_grammar":
      return `Turning the grammar check ${turned}`;
    case "ui.set_typewriter":
      return `Turning typewriter mode ${turned}`;
    case "ui.go_to_heading":
      return typeof args.heading === "string" ? `Going to “${args.heading}”` : "Going to a heading";
    case "ui.find":
      return "Finding in your draft";
    case "ui.set_filter":
      return "Filtering the list";
    case "ui.select_rows":
      return "Ticking rows";
    case "ui.fill_field":
      return "Filling in a field";
    case "ui.move_view":
      return "Moving a panel";
    default:
      return null;
  }
}

/** The rule that stopped a run, in the banner's words. */
export function stopWords(reason: { rule: string; [more: string]: unknown }): string {
  switch (reason.rule) {
    case "max_steps":
      return "used all its steps";
    case "wall_time":
      return "ran out of time";
    case "tokens":
      return "reached this run's size limit";
    case "cost":
      return "reached this run's spending limit";
    case "consecutive_tool_errors":
      return "its tools kept failing";
    case "stagnation": {
      const pattern = reason.pattern as { pattern?: string; count?: number } | undefined;
      if (pattern?.pattern === "repeated_call" && pattern.count) return `repeated the same step ${pattern.count} times`;
      return pattern?.pattern === "alternation" ? "went back and forth between two steps" : "made no progress";
    }
    case "gave_up":
      return "it could not finish this";
    default:
      return "it could not go on";
  }
}

export type BlockChange = { kind: "changed" | "inserted" | "removed" | "moved"; /** The block's name, lower case. */ block: string; /** The heading it sits under. */ section?: string; /** For a moved heading. */ title?: string };

/** "Assistant inserted a callout after the section “Tagged pointers”." One change of the draft, in words. */
export function changeSentence(change: BlockChange): string {
  const a = /^[aeiou]/.test(change.block) ? "an" : "a";
  const where = change.section ? ` in “${change.section}”` : "";
  switch (change.kind) {
    case "inserted":
      return `Assistant inserted ${a} ${change.block}${where}.`;
    case "removed":
      return `Assistant removed ${a} ${change.block}${change.section ? ` from “${change.section}”` : ""}.`;
    case "changed":
      return `Assistant rewrote ${a} ${change.block}${where}.`;
    case "moved":
      return change.title ? `Assistant moved ${change.title}.` : `Assistant moved ${a} ${change.block}${where}.`;
  }
}
