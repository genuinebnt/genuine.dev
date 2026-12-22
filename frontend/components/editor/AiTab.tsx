"use client";

import Transcript from "../admin/assistant/Transcript";
import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Node } from "@tiptap/pm/model";
import type { Check } from "../../lib/editor/checks";
import { sectionAround } from "../../lib/editor/composeTargets";
import { CHAT_PROMPTS, TOOLS } from "../../lib/editor/tools";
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

/**
 * The AI tab: one-click asks about the draft, a conversation that sees the draft (and the
 * site, through retrieval), and the cards an answer becomes when it can be applied (Editor
 * board "✦ AI").
 */
export function AiTab({ session, onAction, onPublish }: { session: EditorSession; onAction: (check: Check) => void; onPublish: () => void }) {
  const { editor, renderer, assistant, sendChat, stats, aiModel, continuity } = session;
  const { turns, busy: chatBusy, stop, decide } = assistant;
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState("");
  const thread = useRef<HTMLDivElement>(null);

  useEffect(() => {
    thread.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [turns.length, card]);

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

  const ask = () => {
    const text = question.trim();
    if (!text || chatBusy) return;
    setQuestion("");
    void sendChat(text);
  };

  const CHIPS: { label: string; go: () => void; tone?: string; /** Needs no model: it reads the checks already run. */ local?: boolean }[] = [
    ...TOOLS.filter((tool) => tool.chip).map((tool) => ({ label: tool.label, go: () => runTool(session, tool), tone: "var(--vio)" })),
    ...CHAT_PROMPTS.map((chip) => ({ label: chip.label, go: () => void sendChat(chip.prompt, chip.label) })),
    { label: "Tighten section", go: tightenSection },
    { label: "Reader questions", go: () => setCard({ kind: "questions", run: Date.now() }), tone: "var(--vio)" },
    ...(continuity ? [{ label: "Series continuity", go: () => setCard({ kind: "series", run: Date.now() }), tone: "var(--vio)" }] : []),
    { label: "Cut to N", go: () => setCard({ kind: "cut", run: Date.now() }), tone: "var(--vio)" },
    { label: "Pictures", go: () => setCard({ kind: "images", run: Date.now() }), tone: "var(--vio)", local: true },
    { label: "Continue writing", go: continueFromCursor },
    { label: "Review the whole draft", go: () => setCard({ kind: "review", run: Date.now() }), tone: "var(--vio)" },
    { label: "Suggest links", go: () => setCard({ kind: "links", run: Date.now() }), tone: "var(--vio)" },
    { label: "Check metadata", go: () => setCard({ kind: "metadata", run: Date.now() }), tone: "var(--vio)" },
    ...(Object.keys(READERS) as ReviewReader[]).map((reader) => ({ label: READERS[reader].chip, go: () => setCard({ kind: "reader", run: Date.now(), reader }), tone: "var(--vio)" })),
    { label: "Check claims", go: () => setCard({ kind: "claims", run: Date.now() }), tone: "var(--vio)", local: true },
    { label: "Check against my other posts", go: () => setCard({ kind: "contradictions", run: Date.now() }), tone: "var(--vio)", local: true },
    { label: "Review before publish", go: () => setCard({ kind: "report", run: Date.now() }), tone: "var(--vio)", local: true },
  ];

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <PendingProposals session={session} />
      <div className="chips" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {CHIPS.map((chip) => (
          <button key={chip.label} className="k-chip sm" type="button" disabled={busy || (!aiModel && !chip.local)} style={chip.tone ? ({ "--c": chip.tone } as CSSProperties) : undefined} onClick={chip.go}>
            {chip.label}
          </button>
        ))}
      </div>
      {!aiModel && session.aiReason && <p className="cap">{session.aiReason}</p>}

      <div className="chat" ref={thread}>
        <Transcript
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
      </div>

      <div className="ask">
        <textarea {...areaProps("chat")}
          className="k-inp"
          placeholder="Ask about this draft…"
          aria-label="Ask AI"
          rows={1}
          value={question}
          disabled={!aiModel}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              ask();
            }
          }}
        />
        <button className="k-btn" type="button" disabled={!aiModel || chatBusy || !question.trim()} onClick={ask}>
          Ask
        </button>
      </div>
      <span className="cap">
        Context: this draft · {stats.links} linked page{stats.links === 1 ? "" : "s"} · shared with the Assistant
        {aiModel ? ` · ${aiModel}` : ""}
      </span>
    </div>
  );
}
