"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { blockSpans, mapSelection, splice, type MappedSelection } from "../../lib/editor/markdownSelection";
import { parseVersions, SUGGEST_INSTRUCTION } from "../../lib/editor/suggest";
import { lineAndColumn } from "../../lib/editor/markdownLines";
import { AI_ACTIONS } from "./FormatStrip";
import { SelectionMenu, type SelectionMenuAction, type SelectionMenuExtra } from "../ui/SelectionMenu";
import { editSpecFor } from "./aiTasks";
import { TextProposalCard, type TextProposal } from "./TextProposalCard";
import type { EditorSession } from "./useEditorSession";
import { failureWords } from "../../lib/failureWords";

type Props = {
  session: EditorSession;
  text: string;
  area: React.RefObject<HTMLTextAreaElement | null>;
  /** The textarea's selection, and whether the mouse is still down on it. */
  selection: { start: number; end: number; dragging: boolean };
  /** Writes the new text through the editor's own Markdown edit, for browsers that cannot insert into the textarea. */
  onEdit: (text: string) => void;
};

const AROUND_CHARS = 600;
const WORDS = "Keep any Markdown in the text. Answer with the new text only.";
const BLOCKS = "The text is whole Markdown blocks: keep every fence and ::: directive valid and closed. Answer with the Markdown only.";

/**
 * The selection tooltip over the Markdown view's textarea (board "Editor · select anything, states and places": Markdown
 * view). The selection is mapped through the codec to whole blocks where it would cut a fence or a directive; the answer is a
 * diff card under the lines, and Accept inserts it into the textarea as one edit ⌘Z undoes. Answers pass the directive
 * linter first, and nothing is written without Accept.
 */
export function MarkdownAssist({ session, text, area, selection, onEdit }: Props) {
  const { editor, renderer, aiModel, ask, aiFailed } = session;
  const [proposal, setProposal] = useState<TextProposal | null>(null);
  const [mode, setMode] = useState<"bar" | "ask">("bar");
  const [question, setQuestion] = useState("");
  const [box, setBox] = useState<{ top: number; bottom: number } | null>(null);
  const latest = useRef(0);
  const barRef = useRef<HTMLDivElement>(null);
  const active = selection.start !== selection.end;

  // The blocks as the codec writes them, found in the text; null (no tooltip) when it rewrites any, so a wrong block is never touched.
  const spans = useMemo(() => {
    if (!editor || !active) return null;
    try {
      const doc = editor.schema.nodeFromJSON(renderer.parse(text));
      const blocks = Array.from({ length: doc.childCount }, (_, index) => ({
        source: renderer.serialize(editor.schema.topNodeType.create(null, [doc.child(index)])),
        kind: doc.child(index).type.name,
      }));
      return blockSpans(text, blocks);
    } catch {
      return null;
    }
  }, [editor, renderer, text, active]);

  const mapped: MappedSelection | null = useMemo(() => (spans ? mapSelection(text, spans, selection.start, selection.end) : null), [spans, text, selection.start, selection.end]);
  const from = mapped?.from;
  const to = mapped?.to;

  // A new selection starts from the bar again.
  useEffect(() => {
    setMode("bar");
    setQuestion("");
  }, [from, to]);

  // The bar sits above the first selected line and the card under the last one; the lines are real elements, so they say where.
  useEffect(() => {
    if (from === undefined || to === undefined) return setBox(null);
    const wrap = area.current?.closest(".mdsrc");
    const lineBox = (offset: number) => wrap?.querySelector<HTMLElement>(`[data-line="${lineAndColumn(text, offset).line}"]`);
    const first = lineBox(from);
    const last = lineBox(to);
    setBox(first && last ? { top: first.offsetTop, bottom: last.offsetTop + last.offsetHeight } : null);
  }, [from, to, text, area]);

  const close = useCallback(() => {
    latest.current += 1;
    setProposal(null);
    setMode("bar");
  }, []);

  /** Sends `instruction` about the mapped range, and shows what comes back: one answer, or Suggest's versions. */
  const run = useCallback(
    async (label: string, instruction: string, range: MappedSelection, versions = false) => {
      const original = text.slice(range.from, range.to);
      const ticket = ++latest.current;
      setProposal({ phase: "working", label });
      try {
        const answer = await ask(`${instruction} ${range.whole ? BLOCKS : WORDS}`.trim(), original, {
          before: text.slice(Math.max(0, range.from - AROUND_CHARS), range.from),
          after: text.slice(range.to, range.to + AROUND_CHARS),
        });
        if (ticket !== latest.current) return;
        const candidates = versions ? parseVersions(answer, original) : [answer.trim()];
        const broken = (candidate: string) => renderer.render(candidate).directives.some((issue) => issue.severity === "error");
        // Words replace words: a blank line would turn one paragraph into two and move text the author did not select.
        const fits = (candidate: string) => candidate && (range.whole || !/\n\s*\n/.test(candidate));
        const usable = (candidates ?? []).filter((candidate) => fits(candidate) && !broken(candidate));
        if (usable.length === 0 || (versions && usable.length < 2)) {
          const reason = !candidates?.length ? "The assistant did not answer in the shape asked for." : (candidates ?? []).some((candidate) => !fits(candidate)) ? "The answer is more than words for this selection; select the whole block to change its shape." : "The answer had a broken block the linter would not pass.";
          setProposal({ phase: "failed", label, message: reason });
          return;
        }
        setProposal({ phase: "ready", label, from: range.from, to: range.to, original, versions: usable, chosen: 0, warning: null });
      } catch (error) {
        if (ticket !== latest.current) return;
        aiFailed(error);
        setProposal({ phase: "failed", label, message: failureWords(error, "The assistant could not answer") });
      }
    },
    [text, ask, renderer, aiFailed],
  );

  const lastAsk = useRef<{ label: string; instruction: string; versions: boolean } | null>(null);
  const start = (label: string, instruction: string, versions = false) => {
    if (!mapped) return;
    lastAsk.current = { label, instruction, versions };
    void run(label, instruction, mapped, versions);
  };
  const retry = () => {
    const again = lastAsk.current;
    if (again && proposal && proposal.phase !== "working") {
      const range = proposal.phase === "ready" ? { from: proposal.from, to: proposal.to, whole: mapped?.whole ?? false } : mapped;
      if (range) void run(again.label, again.instruction, range, again.versions);
    }
  };

  const accept = () => {
    if (proposal?.phase !== "ready") return;
    const proposed = proposal.versions[proposal.chosen];
    const target = area.current;
    if (target) {
      // Inserting through the browser keeps the textarea's own undo history, so ⌘Z takes the whole answer back at once.
      target.focus();
      target.setSelectionRange(proposal.from, proposal.to);
      if (!document.execCommand("insertText", false, proposed)) onEdit(splice(text, proposal.from, proposal.to, proposed));
    } else onEdit(splice(text, proposal.from, proposal.to, proposed));
    close();
  };

  useEffect(() => {
    if (!proposal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      else if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && proposal.phase === "ready") {
        event.preventDefault();
        accept();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // `accept` reads the current proposal and text on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposal, close]);

  if (!aiModel || !mapped || !box) return proposal && box ? card() : null;

  function card() {
    if (!proposal || !box) return null;
    return (
      <TextProposalCard
        className="md-assist"
        proposal={proposal}
        currentText={text}
        onAccept={accept}
        onReject={close}
        onRetry={retry}
        onChoose={(chosen) => setProposal((now) => (now?.phase === "ready" ? { ...now, chosen } : now))}
      />
    );
  }

  // The shared selection menu (M346): Ask ✦ in the bar, what only the editor does behind "⋯".
  const actions: SelectionMenuAction[] = [{ id: "ask", label: "Ask", icon: "star", onSelect: () => setMode("ask") }];
  const extras: SelectionMenuExtra[] = [
    ...AI_ACTIONS.flatMap((action) => {
      const spec = editSpecFor(action);
      return spec ? [{ id: action, label: action, icon: "star" as const, onSelect: () => start(spec.kind, spec.instruction) }] : [];
    }),
    { id: "suggest", label: "Suggest", icon: "star", onSelect: () => start("Suggest", SUGGEST_INSTRUCTION, true) },
  ];

  return (
    <>
      {!selection.dragging && !proposal && (
        <div ref={barRef} className={mode === "ask" ? "ag-tip md-tip ask" : "ag-sel md-tip"} role={mode === "ask" ? "toolbar" : undefined} aria-label={mode === "ask" ? "Assistant actions for the selection" : undefined} style={{ top: Math.max(box.top - 40, 0) } as CSSProperties} onMouseDown={(event) => mode === "bar" && event.preventDefault()}>
          {mode === "ask" ? (
            <>
              <input
                {...fieldProps("chat")}
                autoFocus
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Tell it what to change…"
                aria-label="Tell the assistant what to do with the selection"
                onKeyDown={(event) => {
                  if (event.key === "Enter" && question.trim()) {
                    event.preventDefault();
                    start("Ask", `${question.trim()}.`);
                  } else if (event.key === "Escape") setMode("bar");
                }}
              />
              <kbd>↵</kbd>
            </>
          ) : (
            <SelectionMenu actions={actions} extras={extras} ariaLabel="Assistant actions for the selection" side="above" />
          )}
        </div>
      )}
      {proposal && (
        <div className="md-assist-slot" style={{ top: box.bottom + 6 }}>
          {card()}
        </div>
      )}
    </>
  );
}
