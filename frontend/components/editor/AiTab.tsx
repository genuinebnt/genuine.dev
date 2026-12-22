"use client";

import Composer, { type ComposerHandle } from "../admin/assistant/Composer";
import ContextChips from "../admin/assistant/ContextChips";
import Transcript from "../admin/assistant/Transcript";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Node } from "@tiptap/pm/model";
import { pageBackground } from "../../lib/agent/background";
import type { Command } from "../../lib/agent/composer";
import { restoreContext } from "../../lib/agent/context";
import { DRAFT_CHIP } from "../../lib/agent/editorContext";
import { caretKind } from "../../lib/editor/composeTargets";
import type { Check } from "../../lib/editor/checks";
import { sectionAround } from "../../lib/editor/composeTargets";
import { CHAT_PROMPTS, TOOLS, toolsFor } from "../../lib/editor/tools";
import { COSTS, toolHint } from "../../lib/editor/toolCommands";
import { continueWriting } from "./aiTasks";
import { DefineCard } from "./DefineCard";
import { ClaimsCard } from "./ClaimsCard";
import { ContradictionsCard } from "./ContradictionsCard";
import { LinksCard } from "./LinksCard";
import { MetadataCard } from "./MetadataCard";
import { PendingProposals } from "./PendingProposals";
import { CutCard } from "./CutCard";
import { ImagesCard } from "./ImagesCard";
import { ReaderQuestionsCard } from "./ReaderQuestionsCard";
import { ReportCard } from "./ReportCard";
import { SeriesCard } from "./SeriesCard";
import { runTool } from "./runTool";
import { CodeToolCard } from "./CodeToolCard";
import { ChoreographyCard } from "./ChoreographyCard";
import { DiagramCard } from "./DiagramCard";
import { RepurposeCard } from "./RepurposeCard";
import { SvgCleanCard } from "./SvgCleanCard";
import { TitleLabCard } from "./TitleLabCard";
import { TldrCard } from "./TldrCard";
import type { ReviewReader } from "../../lib/admin/client";
import { READERS, ReviewCard } from "./ReviewCard";
import type { EditorSession } from "./useEditorSession";

type Card =
  | { kind: "review"; run: number }
  | { kind: "links"; run: number }
  | { kind: "claims"; run: number }
  | { kind: "contradictions"; run: number }
  | { kind: "reader"; run: number; reader: ReviewReader }
  | { kind: "metadata"; run: number }
  | { kind: "report"; run: number }
  | { kind: "cut"; run: number }
  | { kind: "images"; run: number }
  | { kind: "questions"; run: number }
  | { kind: "series"; run: number }
  | { kind: "section"; doc: Node; from: number; to: number; heading: string; markdown: string; delta: number };

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** The section the cursor is in: from its heading to the next heading at the same level or above. */
function sectionAt(session: EditorSession): { from: number; to: number; heading: string } | null {
  const { editor } = session;
  return editor ? sectionAround(editor.state.doc, editor.state.selection.from) : null;
}

type Chip = {
  /** The chip's `/` command. */
  name: string;
  label: string;
  /** What pressing it makes, for the `/` menu. */
  hint: string;
  go: () => void;
  tone?: string;
  /** Needs no model: it reads the checks already run. */
  local?: boolean;
};

const PROMPT_NAMES: Record<(typeof CHAT_PROMPTS)[number]["label"], string> = { "Posts to link": "posts-to-link", "Check the code claims": "code-claims", "Suggest an outline": "outline" };

/**
 * The AI tab (board "Editor · assistant tab as a thread"): the assistant's one thread seen from the draft. What it is given shows
 * as chips, one-click asks and the cards an answer becomes sit with the conversation, and the composer is the assistant's own,
 * whose `/` menu also runs the editor's tools.
 */
export function AiTab({ session, onAction, onPublish, phone = false }: { session: EditorSession; onAction: (check: Check) => void; onPublish: () => void; phone?: boolean }) {
  const { editor, renderer, assistant, sendChat, aiModel, continuity } = session;
  const { turns, busy: chatBusy, stop, decide } = assistant;
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLSpanElement>(null);
  const composer = useRef<ComposerHandle>(null);

  // A new message, a finished answer or a new card is brought into view above the composer.
  const latest = turns.at(-1);
  const latestStatus = latest?.role === "bot" ? latest.view.status : null;
  useEffect(() => {
    if (turns.length > 0 || card) end.current?.scrollIntoView({ block: "nearest" });
  }, [turns.length, latestStatus, card]);

  const run = (task: () => Promise<void>) => {
    setBusy(true);
    task()
      .catch(session.aiFailed)
      .finally(() => setBusy(false));
  };

  const tightenSection = () => {
    const section = sectionAt(session);
    if (!editor || !section) return;
    run(async () => {
      const slice = editor.state.doc.slice(section.from, section.to).content;
      const source = renderer.serialize(editor.schema.topNodeType.create(null, slice));
      const answer = await session.ask(
        "Tighten this section: cut repetition and filler, keep every fact, heading, code block, link and ::: directive exactly as written. Answer with the section's Markdown only.",
        source,
      );
      setCard({ kind: "section", doc: editor.state.doc, ...section, markdown: answer, delta: words(answer) - words(source) });
    });
  };

  const continueFromCursor = () => run(() => continueWriting(session));

  const applySection = (section: Extract<Card, { kind: "section" }>) => {
    if (!editor) return;
    if (editor.state.doc !== section.doc) {
      session.notify({ icon: "!", tone: "var(--warn)", text: "The section changed since", detail: "ask again to tighten the new text" });
      setCard(null);
      return;
    }
    editor.chain().focus().insertContentAt({ from: section.from, to: section.to }, renderer.parse(section.markdown).content ?? []).run();
    setCard(null);
  };

  const open = (kind: Exclude<Card["kind"], "section" | "reader">) => () => setCard({ kind, run: Date.now() });

  const chips: Chip[] = [
    ...TOOLS.filter((tool) => tool.chip).map((tool) => ({ name: tool.id, label: tool.label, hint: toolHint(tool), go: () => runTool(session, tool), tone: "var(--vio)" })),
    ...CHAT_PROMPTS.map((chip) => ({ name: PROMPT_NAMES[chip.label], label: chip.label, hint: `answers here, ${COSTS.model}`, go: () => void sendChat(chip.prompt, chip.label) })),
    { name: "tighten-section", label: "Tighten section", hint: `a new section to accept, ${COSTS.model}`, go: tightenSection },
    { name: "reader-questions", label: "Reader questions", hint: `questions a reader would ask, ${COSTS.model}`, go: open("questions"), tone: "var(--vio)" },
    ...(continuity ? [{ name: "series-continuity", label: "Series continuity", hint: `the post against its series, ${COSTS.model}`, go: open("series"), tone: "var(--vio)" }] : []),
    { name: "cut", label: "Cut to N", hint: `what to cut to reach a length, ${COSTS.model}`, go: open("cut"), tone: "var(--vio)" },
    { name: "pictures", label: "Pictures", hint: `the draft's images, ${COSTS.local}`, go: open("images"), tone: "var(--vio)", local: true },
    { name: "continue-writing", label: "Continue writing", hint: `from the cursor, ${COSTS.model}`, go: continueFromCursor },
    { name: "review", label: "Review the whole draft", hint: `every section, fixes to accept, ${COSTS.model}`, go: open("review"), tone: "var(--vio)" },
    { name: "links", label: "Suggest links", hint: `your posts to link, ${COSTS.model}`, go: open("links"), tone: "var(--vio)" },
    { name: "metadata", label: "Check metadata", hint: `title, tags, summary and alt text, ${COSTS.model}`, go: open("metadata"), tone: "var(--vio)" },
    ...(Object.keys(READERS) as ReviewReader[]).map((reader) => ({ name: `reader-${reader}`, label: READERS[reader].chip, hint: `the draft read as that reader, ${COSTS.model}`, go: () => setCard({ kind: "reader", run: Date.now(), reader }), tone: "var(--vio)" })),
    { name: "claims", label: "Check claims", hint: `claims with no figure or source, ${COSTS.local}`, go: open("claims"), tone: "var(--vio)", local: true },
    { name: "contradictions", label: "Check against my other posts", hint: `where posts disagree, ${COSTS.local}`, go: open("contradictions"), tone: "var(--vio)", local: true },
    { name: "before-publish", label: "Review before publish", hint: `every check, ranked, ${COSTS.local}`, go: open("report"), tone: "var(--vio)", local: true },
  ];
  const blocked = (chip: Chip) => busy || (!aiModel && !chip.local);

  /** A one-click ask is about the draft, so it puts the draft back into what the assistant is given. */
  const press = (chip: Chip) => {
    restoreContext(DRAFT_CHIP);
    chip.go();
  };

  // Read when the menu opens, so the tools offered suit the block the cursor is in then.
  const commandsNow = useRef<() => Command[]>(() => []);
  useLayoutEffect(() => {
    commandsNow.current = () => {
      const offered: Command[] = chips.filter((chip) => !blocked(chip)).map((chip) => ({ name: chip.name, hint: chip.hint, does: "call", run: () => press(chip) }));
      if (!editor || !aiModel || busy) return offered;
      const { from, empty } = editor.state.selection;
      const tools = toolsFor(caretKind(editor.state.doc, from), !empty).filter((tool) => !offered.some((command) => command.name === tool.id));
      return [...offered, ...tools.map((tool): Command => ({ name: tool.id, hint: toolHint(tool), does: "call", run: () => runTool(session, tool) }))];
    };
  });
  const commands = useCallback(() => commandsNow.current(), []);

  return (
    <div className="ed-ai">
      <PendingProposals session={session} />
      <div className="ed-ai-ctx">
        <span className="cap">What it is given</span>
        <ContextChips />
      </div>
      <div className="chips">
        {chips.map((chip) => (
          <button key={chip.label} className="k-chip sm" type="button" disabled={blocked(chip)} style={chip.tone ? ({ "--c": chip.tone } as CSSProperties) : undefined} onClick={() => press(chip)}>
            {chip.label}
          </button>
        ))}
      </div>
      {!aiModel && session.aiReason && <p className="cap">{session.aiReason}</p>}

      <div className="chat" aria-live="polite" aria-busy={chatBusy}>
        <Transcript
          answerActions
          turns={turns}
          onStop={stop}
          onRetry={(prompt) => void sendChat(prompt)}
          onDecide={decide}
          onTryAgain={(turn, call) => {
            decide(turn, call, false);
            void sendChat("That is not quite right. Try again, differently.");
          }}
        />

        {card?.kind === "section" && (
          <div className="k-ai-card">
            <div className="h">
              Tighten · {card.heading} · {card.delta <= 0 ? "−" : "+"}
              {Math.abs(card.delta)} words
            </div>
            <p style={{ whiteSpace: "pre-wrap", maxHeight: 220, overflow: "auto", overscrollBehavior: "contain", margin: 0 }}>{card.markdown}</p>
            <div className="k-ai-acts">
              <button className="go" type="button" onClick={() => applySection(card)}>
                Replace section
              </button>
              <button type="button" disabled={busy} onClick={tightenSection}>
                Try again
              </button>
              <button type="button" onClick={() => setCard(null)}>
                Discard
              </button>
            </div>
          </div>
        )}

        {card?.kind === "metadata" && <MetadataCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "questions" && <ReaderQuestionsCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "series" && continuity && <SeriesCard key={card.run} session={session} context={continuity} onClose={() => setCard(null)} />}
        {card?.kind === "cut" && <CutCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "images" && <ImagesCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "report" && <ReportCard key={card.run} session={session} onAction={onAction} onPublish={onPublish} onClose={() => setCard(null)} />}
        {card?.kind === "review" && <ReviewCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "claims" && <ClaimsCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "contradictions" && <ContradictionsCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "links" && <LinksCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "reader" && <ReviewCard key={card.run} session={session} reader={card.reader} onClose={() => setCard(null)} />}

        {session.toolCard?.kind === "title-lab" && <TitleLabCard key={session.toolCard.run} session={session} onClose={() => session.showToolCard(null)} />}
        {session.toolCard?.kind === "tldr" && <TldrCard key={session.toolCard.run} session={session} onClose={() => session.showToolCard(null)} />}
        {session.toolCard?.kind === "code-tool" && <CodeToolCard key={session.toolCard.run} session={session} tool={session.toolCard.tool} code={session.toolCard.code} onClose={() => session.showToolCard(null)} />}
        {session.toolCard?.kind === "repurpose" && <RepurposeCard key={session.toolCard.run} session={session} onClose={() => session.showToolCard(null)} />}
        {session.toolCard?.kind === "diagram-spec" && <DiagramCard key={session.toolCard.run} session={session} source={session.toolCard.source} after={session.toolCard.after} onClose={() => session.showToolCard(null)} />}
        {session.toolCard?.kind === "animate-diagram" && <ChoreographyCard key={session.toolCard.run} session={session} svg={session.toolCard.svg} block={session.toolCard.block} source={session.toolCard.source} onClose={() => session.showToolCard(null)} />}
        {session.toolCard?.kind === "clean-svg" && <SvgCleanCard key={session.toolCard.run} session={session} doc={session.toolCard.doc} block={session.toolCard.block} markdown={session.toolCard.markdown} onClose={() => session.showToolCard(null)} />}
        {session.toolCard?.kind === "define" && <DefineCard key={session.toolCard.run} session={session} term={session.toolCard.term} after={session.toolCard.after} definition={session.toolCard.definition} onClose={() => session.showToolCard(null)} />}

        {busy && (
          <div className="k-msg ai" style={{ justifySelf: "start" }}>
            <span className="k-typing">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        <span className="ed-ai-end" ref={end} />
      </div>

      <div className="ed-ai-comp">
        <Composer ref={composer} variant={phone ? "phone" : "dock"} background={pageBackground} commands={commands} globalKeys={false} disabled={!aiModel} />
        <span className="cap">
          The same conversation as the Assistant page
          {aiModel ? ` · ${aiModel}` : ""}
        </span>
      </div>
    </div>
  );
}
