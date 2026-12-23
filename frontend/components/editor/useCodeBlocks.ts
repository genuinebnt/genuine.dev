"use client";

import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminCodeStatus, adminFixBlock, adminTestBlock } from "../../lib/admin/client";
import { codeTargets, type CodeTarget } from "../../lib/editor/codeBlocks";
import { MAX_FIX_ROUNDS, TEST_PARALLELISM, describeOutcome, runPool, type CodeOutcome, type FixAttempt, type FixRound } from "../../lib/editor/codeResults";
import type { Rendered } from "../../lib/editor/renderWasm";
import { codeResultKey, refreshCodeResults } from "./extensions/codeResults";
import { failureWords } from "../../lib/failureWords";

/** What is known about one runnable block: waiting, running, or its outcome for the code it was run with. */
export type CodeEntry = { phase: "queued" | "running" | "done"; outcome: CodeOutcome | null; code: string };

export type CodeFix = {
  block: number;
  original: string;
  phase: "working" | "done" | "failed";
  /** The round being asked for or the last one answered, 1 to 3. */
  round: number;
  last: FixRound | null;
  error: string | null;
};

export type CodeBlocks = {
  /** Whether the site has a sandbox; `null` until it has answered. */
  status: { available: boolean; reason: string | null } | null;
  /** The draft's runnable blocks. */
  targets: CodeTarget[];
  /** Any code block at all, runnable or not, so the Checks group knows to appear. */
  hasCode: boolean;
  /** Results that still belong to the code now in the block. */
  results: Record<number, CodeEntry>;
  testing: boolean;
  testAll: () => Promise<void>;
  /** Tests one block as it reads now. */
  testBlock: (target: CodeTarget) => Promise<void>;
  stopTesting: () => void;
  fix: CodeFix | null;
  startFix: (target: CodeTarget) => Promise<void>;
  stopFix: () => void;
  acceptFix: () => void;
  closeFix: () => void;
};

/**
 * "Test all blocks" for the editor (board EditorAssist 8 and 9): runs the draft's runnable blocks two at a time on the
 * server, keeps each result for the code it was run with, and drives the three-round fix loop. Nothing is changed in
 * the document until a fix is accepted.
 */
export function useCodeBlocks({ editor, rendered, markdown, aiReady }: { editor: Editor; rendered: Rendered | null; markdown: () => string; aiReady: boolean }): CodeBlocks {
  const [status, setStatus] = useState<CodeBlocks["status"]>(null);
  const [entries, setEntries] = useState<Record<number, CodeEntry>>({});
  const [testing, setTesting] = useState(false);
  const [fix, setFix] = useState<CodeFix | null>(null);
  const stopTest = useRef(false);
  const stopLoop = useRef(false);

  useEffect(() => {
    let live = true;
    adminCodeStatus().then(
      (answer) => live && setStatus(answer),
      () => live && setStatus({ available: false, reason: "The sandbox could not be asked." }),
    );
    return () => {
      live = false;
    };
  }, []);

  const targets = useMemo(() => (rendered ? codeTargets(editor.state.doc, rendered.runnable ?? []) : []), [editor, rendered]);
  const hasCode = useMemo(() => {
    let found = false;
    editor.state.doc.descendants((node) => {
      if (node.type.name === "codeBlock") found = true;
      return !found;
    });
    return found;
    // `rendered` changes with the document, which is when the answer can change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, rendered]);

  // A result stays only while the block still holds the code it was run with.
  const results = useMemo(() => {
    const kept: Record<number, CodeEntry> = {};
    for (const target of targets) {
      const entry = entries[target.index];
      if (entry && entry.code === target.code) kept[target.index] = entry;
    }
    return kept;
  }, [targets, entries]);

  // The line under each tested block.
  useEffect(() => {
    const lines = editor.storage.codeResults.byCode;
    lines.clear();
    for (const target of targets) {
      const outcome = results[target.index]?.outcome;
      if (!outcome || target.project) continue;
      const look = describeOutcome(outcome);
      const tone = look.dot === "b" ? "var(--bad)" : look.dot === "w" ? "var(--warn)" : look.dot === "i" ? "var(--dim)" : "var(--grn)";
      const word = outcome.status === "passed" ? "passes" : outcome.status === "flaky" ? "flaky" : outcome.status === "failed" ? "fails" : "";
      lines.set(codeResultKey(target.language, target.code), { tone, text: `${word ? `${word} · ` : ""}${look.line.replace(/^passes · /, "")} · timings are indicative: one shared CPU` });
    }
    refreshCodeResults(editor);
  }, [editor, targets, results]);

  const setEntry = useCallback((index: number, entry: CodeEntry) => setEntries((known) => ({ ...known, [index]: entry })), []);

  const testOne = useCallback(
    async (target: CodeTarget, document: string) => {
      setEntry(target.index, { phase: "running", outcome: null, code: target.code });
      try {
        setEntry(target.index, { phase: "done", outcome: await adminTestBlock(document, target.index), code: target.code });
      } catch (error) {
        const message = failureWords(error, "The sandbox did not answer.");
        setEntry(target.index, {
          phase: "done",
          code: target.code,
          outcome: { block: target.index, language: target.language, expected: null, status: "unavailable", reason: null, runs: [], mismatch: null, message },
        });
      }
    },
    [setEntry],
  );

  const testAll = useCallback(async () => {
    if (testing || !status?.available) return;
    const document = markdown();
    const queue = targets.slice();
    stopTest.current = false;
    setTesting(true);
    for (const target of queue) setEntry(target.index, { phase: "queued", outcome: null, code: target.code });
    await runPool(queue, TEST_PARALLELISM, (target) => testOne(target, document), () => stopTest.current);
    // Blocks never started because testing was stopped go back to untested.
    setEntries((known) => Object.fromEntries(Object.entries(known).filter(([, entry]) => entry.phase === "done")));
    setTesting(false);
  }, [testing, status, markdown, targets, setEntry, testOne]);

  // The target is from the last render; the block may have changed since (the `/ai` text was just removed from it).
  const testBlock = useCallback(
    (target: CodeTarget) => testOne({ ...target, code: target.project ? "" : (editor.state.doc.nodeAt(target.pos)?.textContent ?? target.code) }, markdown()),
    [editor, testOne, markdown],
  );

  const startFix = useCallback(
    async (target: CodeTarget) => {
      if (!aiReady || fix?.phase === "working") return;
      stopLoop.current = false;
      const attempts: FixAttempt[] = [];
      const document = markdown();
      let last: FixRound | null = null;
      for (let round = 1; round <= MAX_FIX_ROUNDS; round += 1) {
        if (stopLoop.current) return setFix(null);
        setFix({ block: target.index, original: target.code, phase: "working", round, last, error: null });
        try {
          last = await adminFixBlock(document, target.index, attempts);
        } catch (error) {
          return setFix({ block: target.index, original: target.code, phase: "failed", round, last, error: failureWords(error, "The fix could not be tried.") });
        }
        if (last.state !== "still_failing") break;
        attempts.push({ code: last.code, error: last.failure ?? "" });
      }
      if (!stopLoop.current) setFix({ block: target.index, original: target.code, phase: "done", round: last?.round ?? MAX_FIX_ROUNDS, last, error: null });
    },
    [aiReady, fix, markdown],
  );

  const stopFix = useCallback(() => {
    stopLoop.current = true;
  }, []);

  const closeFix = useCallback(() => {
    stopLoop.current = true;
    setFix(null);
  }, []);

  const acceptFix = useCallback(() => {
    const candidate = fix?.last;
    if (!fix || !candidate || candidate.state !== "passes") return;
    const target = targets.find((one) => one.index === fix.block && one.code === fix.original);
    const node = target && editor.state.doc.nodeAt(target.pos);
    if (!target || !node) return;
    // One undo step puts the original back.
    editor.view.dispatch(editor.state.tr.replaceWith(target.pos + 1, target.pos + node.nodeSize - 1, editor.state.schema.text(candidate.code)).scrollIntoView());
    setFix(null);
    // The fix ran clean on the server; run it once more as the draft's own block so the result is on the page.
    const changed: CodeTarget = { ...target, code: candidate.code };
    void testOne(changed, markdown());
  }, [fix, targets, editor, testOne, markdown]);

  return { status, targets, hasCode, results, testing, testAll, testBlock, stopTesting: () => (stopTest.current = true), fix, startFix, stopFix, acceptFix, closeFix };
}

/** The finished outcomes that are still about the code in their block, with where each block is: what Checks and the report read. */
export function codeFindings(targets: CodeTarget[], results: Record<number, CodeEntry>): { pos: number; outcome: CodeOutcome }[] {
  return targets.flatMap((target) => {
    const outcome = results[target.index]?.outcome;
    return outcome ? [{ pos: target.pos, outcome }] : [];
  });
}
