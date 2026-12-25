import { runAction } from "../../lib/actions/registry";
import { PROSE_ABOUT_CODE, unquotedClaims } from "../../lib/editor/codeActions";
import { blockRangeAt, blockTargetAt, insertTargetAt } from "../../lib/editor/composeTargets";
import { adminCaseRequests } from "../../lib/admin/client";
import { takesCases } from "../../lib/editor/caseTrial";
import { drawnSvg } from "../../lib/editor/svgClean";
import { transitionInstruction, transitionPlan } from "../../lib/editor/sections";
import { toolById, type Tool } from "../../lib/editor/tools";
import { runCite } from "./citeTool";
import { runClarityPass, runConsistency, runStylePass } from "./passTools";
import type { CodeContext, EditorSession } from "./useEditorSession";
import type { ComposeTarget } from "./draftMarkdown";
import { rewriteTask } from "./talk/itemTasks";
import type { Verify } from "./talk/task";

/** Where `tool`'s answer goes for the editor's current selection, by the scope the tool declares. */
function targetFor(session: EditorSession, tool: Tool, range: Range): ComposeTarget | null {
  const { editor } = session;
  if (!editor) return null;
  const { doc } = editor.state;
  const selection = range;
  switch (tool.scope) {
    case "start":
      return { mode: "insert", from: 0, to: 0 };
    case "selection":
      return { mode: "replace", from: selection.from, to: selection.to };
    case "block":
      return blockTargetAt(doc, selection.from);
    case "after":
      return insertTargetAt(doc, selection.to);
  }
}

/**
 * Runs a registry tool in the box under what it is about, or where its answer goes. An answer that
 * goes beside the selection cannot see it, so the instruction carries the selected words.
 */
export function runTool(session: EditorSession, tool: Tool, over?: Range): void {
  const { editor, talks } = session;
  if (!editor) return;
  const { from, to } = over ?? editor.state.selection;
  if (tool.handler && runHandled(session, tool, { from, to })) return;
  if (tool.strip) {
    // With nothing selected the tool works on the whole paragraph the caret is in.
    const { $from } = editor.state.selection;
    const [start, end] = from === to && $from.parent.isTextblock ? [$from.start(), $from.end()] : [from, to];
    talks.ask(rewriteTask(tool.label), { mode: "replace", from: start, to: end });
    return;
  }
  const target = targetFor(session, tool, { from, to });
  if (!target) return;
  const selected = to > from ? editor.state.doc.textBetween(from, to, "\n") : "";
  const aboutSelection = selected && target.mode === "insert" ? `The selected text is: “${selected}”. ` : "";
  talks.ask({ asked: tool.label, instruction: `${aboutSelection}${tool.instruction}`, keepsWords: tool.keepsWords, verify: verifierFor(session, tool, from), countedAs: tool.label }, target);
}

type Range = { from: number; to: number };

/** Offers to make a block from a photo, at the cursor. */
export function openPhotoDrawing(session: EditorSession): void {
  const { editor } = session;
  if (!editor) return;
  const { from, to } = insertTargetAt(editor.state.doc, editor.state.selection.to);
  session.openResult({ kind: "photo-drawing", place: { from, to } });
}

/** Draws or tests the code block at `pos`, and `line` of it above all; what comes back is offered after the block. */
export function runCodeTool(session: EditorSession, what: "draw" | "test", pos: number, line: number | null): void {
  const node = session.editor?.state.doc.nodeAt(pos);
  if (!node) return;
  const code = node.textContent;
  const pointed = line === null ? "" : `line ${line}, “${code.split("\n")[line - 1]?.trim() ?? ""}”`;
  if (what === "draw") {
    session.openResult({ kind: "diagram-spec", source: pointed ? `${code}\n\nShow what ${pointed}, does and what it touches; leave out what has nothing to do with it.` : code, after: pos + node.nodeSize });
    return;
  }
  const tool = toolById("add-test");
  if (tool) runTool(session, pointed ? { ...tool, instruction: `${tool.instruction} Test what ${pointed}, is there for: the test must fail without it.` } : tool, { from: pos + 1, to: pos + node.nodeSize - 1 });
}

/** The code block holding `range`, with the selected text when something inside it is selected and the whole block otherwise. */
function codeContextAt(session: EditorSession, { from, to }: Range): CodeContext | null {
  const { editor } = session;
  if (!editor) return null;
  const { doc } = editor.state;
  const block = blockRangeAt(doc, from);
  const node = block && doc.nodeAt(block.from);
  if (!block || node?.type.name !== "codeBlock") return null;
  const selected = to > from ? doc.textBetween(from, Math.min(to, block.to - 1), "\n") : "";
  const language = typeof node.attrs.language === "string" && node.attrs.language ? node.attrs.language : null;
  return { source: selected.trim() ? selected : node.textContent, language, block, after: block.to };
}

/**
 * Prose about code claims things about the code; every quote in it must be in the code block it is about (W13). Other
 * tools have no such promise to keep.
 */
function verifierFor(session: EditorSession, tool: Tool, pos: number): Verify | undefined {
  const { editor } = session;
  if (!editor || !PROSE_ABOUT_CODE.has(tool.id)) return undefined;
  const block = blockRangeAt(editor.state.doc, pos);
  const source = block ? (editor.state.doc.nodeAt(block.from)?.textContent ?? "") : "";
  return (answer) => unquotedClaims(answer, source).map((quote) => `Quoted but not in your code: \`${quote}\``);
}

function notifyNoSandbox(session: EditorSession, reason: string | null) {
  session.notify({ icon: "play", tone: "var(--warn)", text: "Running code isn’t set up on this site", detail: reason ?? "it needs the sandbox runner" });
}

/** The tools that do more than send an instruction: rules in the browser first, or a card. True once handled. */
function runHandled(session: EditorSession, tool: Tool, { from, to }: Range): boolean {
  const { editor, talks } = session;
  if (!editor) return false;
  const empty = from === to;
  switch (tool.handler) {
    case "clarity":
      void runClarityPass(session).catch(session.aiFailed);
      return true;
    case "style-pass":
      void runStylePass(session).catch(session.aiFailed);
      return true;
    case "consistency":
      void runConsistency(session).catch(session.aiFailed);
      return true;
    case "define": {
      const term = empty ? "" : editor.state.doc.textBetween(from, to, " ").trim();
      if (!term || term.split(/\s+/).length > 5) {
        session.notify({ icon: "pointer", tone: "var(--warn)", text: "Select just the term", detail: "one to five words" });
        return true;
      }
      session.openResult({ kind: "define", term, after: insertTargetAt(editor.state.doc, to).from });
      return true;
    }
    case "cite":
      void runCite(session, { from, to });
      return true;
    case "title-lab":
    case "tldr":
    case "repurpose":
      session.openResult({ kind: tool.handler });
      return true;
    case "types-diagram":
    case "version-stamp":
    case "command":
    case "regex":
    case "complexity":
    case "error-decoder": {
      // The error decoder reads the whole block: a selection there is the code, never the error.
      const code = codeContextAt(session, { from, to: tool.handler === "error-decoder" ? from : to });
      if (!code) {
        session.notify({ icon: "code", tone: "var(--warn)", text: "Put the caret in a code block", detail: `${tool.label} reads the code under it` });
        return true;
      }
      session.openResult({ kind: "code-tool", tool: tool.handler, code });
      return true;
    }
    case "cases": {
      const block = blockRangeAt(editor.state.doc, from);
      const node = block && editor.state.doc.nodeAt(block.from);
      // Text, and code in a language the sandbox has no cases for, gets the table of what may be missing instead.
      if (!block || node?.type.name !== "codeBlock" || !takesCases(String(node.attrs.language ?? ""))) return false;
      const { status } = session.codeBlocks;
      if (status && !status.available) {
        session.notify({ icon: "play", tone: "var(--warn)", text: "Nothing is run here, so these are the AI’s guesses", detail: status.reason ?? "it needs the sandbox runner" });
        return false;
      }
      editor.commands.tryCases(block.from, adminCaseRequests);
      return true;
    }
    case "diagram-spec": {
      const block = blockRangeAt(editor.state.doc, from);
      const source = block ? editor.state.doc.textBetween(block.from, block.to, "\n").trim() : "";
      if (!block || !source) {
        session.notify({ icon: "pointer", tone: "var(--warn)", text: "Put the caret in the paragraph", detail: "Add a diagram reads the paragraph under it" });
        return true;
      }
      session.openResult({ kind: "diagram-spec", source, after: block.to });
      return true;
    }
    case "animate-diagram": {
      const selected = editor.state.doc.nodeAt(from);
      const block = selected?.isBlock && to - from === selected.nodeSize ? { from, to } : blockRangeAt(editor.state.doc, from);
      const slice = block && editor.state.doc.slice(block.from, block.to).content;
      const markdown = slice ? session.renderer.serialize(editor.schema.topNodeType.create(null, slice)) : "";
      const svg = drawnSvg(markdown, session.renderer);
      if (!block || !svg) {
        session.notify({ icon: "pointer", tone: "var(--warn)", text: "Put the caret in a diagram", detail: "Animate this diagram reads the drawing under it" });
        return true;
      }
      // The paragraph above is what the animation has to explain; without one, the diagram's own words will do.
      const above = editor.state.doc.resolve(block.from).nodeBefore?.textContent.trim();
      session.openResult({ kind: "animate-diagram", svg, block, source: above || markdown });
      return true;
    }
    case "clean-svg": {
      // A drawing is a block of its own, so clicking it selects the whole node, which sits between blocks rather than inside one.
      const selected = editor.state.doc.nodeAt(from);
      const block = selected?.isBlock && to - from === selected.nodeSize ? { from, to } : blockRangeAt(editor.state.doc, from);
      if (!block) {
        session.notify({ icon: "code", tone: "var(--warn)", text: "Put the caret in the SVG's block", detail: "Clean this SVG reads the block under it" });
        return true;
      }
      const slice = editor.state.doc.slice(block.from, block.to).content;
      const markdown = session.renderer.serialize(editor.schema.topNodeType.create(null, slice));
      session.openResult({ kind: "clean-svg", block, markdown });
      return true;
    }
    case "visual":
      session.visual.open({ whole: tool.places === "document" });
      return true;
    case "visual-pass":
      runAction("editor.openPanel", { panel: "checks" });
      void session.visualPass.run();
      return true;
    case "run-block": {
      const { status, targets, testBlock } = session.codeBlocks;
      const at = blockRangeAt(editor.state.doc, from)?.from;
      const target = targets.find((one) => one.pos === at);
      if (status && !status.available) {
        notifyNoSandbox(session, status.reason);
      } else if (!target) {
        session.notify({ icon: "play", tone: "var(--dim)", text: "This block isn’t marked “Readers can run it”", detail: "mark it in the Block tab, then run it" });
      } else {
        void testBlock(target);
      }
      return true;
    }
    case "test-blocks": {
      const { status, targets } = session.codeBlocks;
      runAction("editor.openPanel", { panel: "checks" });
      if (status && !status.available) {
        notifyNoSandbox(session, status.reason);
      } else if (targets.length === 0) {
        session.notify({ icon: "play", tone: "var(--dim)", text: "No block is marked “Readers can run it”", detail: "mark one in the Block tab" });
      } else {
        void session.codeBlocks.testAll();
      }
      return true;
    }
    case "split":
      runAction("editor.openPanel", { panel: "checks" });
      void session.split.run();
      return true;
    case "transition": {
      const plan = transitionPlan(editor.state.doc, from, to);
      if (!plan) {
        session.notify({ icon: "paragraph", tone: "var(--warn)", text: "Put the caret in a heading, or select across two sections", detail: "the bridge goes between them" });
        return true;
      }
      talks.ask({ asked: tool.label, instruction: transitionInstruction(plan), countedAs: tool.label }, { mode: "insert", from: plan.insertAt, to: plan.insertAt });
      return true;
    }
    default:
      return false;
  }
}
