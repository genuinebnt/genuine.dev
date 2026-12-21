"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Node } from "@tiptap/pm/model";
import type { Check } from "../../lib/editor/checks";
import { tabHref } from "../../lib/editor/openTabs";
import { continueWriting, draftSummary } from "./aiTasks";
import { DefineCard } from "./DefineCard";
import { LinksCard } from "./LinksCard";
import { MetadataCard } from "./MetadataCard";
import { PendingProposals } from "./PendingProposals";
import { ReportCard } from "./ReportCard";
import type { ReviewReader } from "../../lib/admin/client";
import { READERS, ReviewCard } from "./ReviewCard";
import type { EditorSession } from "./useEditorSession";

type Card =
  | { kind: "titles"; options: { title: string; note: string }[]; picked: number }
  | { kind: "review"; run: number }
  | { kind: "links"; run: number }
  | { kind: "reader"; run: number; reader: ReviewReader }
  | { kind: "metadata"; run: number }
  | { kind: "report"; run: number }
  | { kind: "section"; doc: Node; from: number; to: number; heading: string; markdown: string; delta: number };

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** The section the cursor is in: from its heading to the next heading at the same level or above. */
function sectionAt(session: EditorSession): { from: number; to: number; heading: string } | null {
  const { editor } = session;
  if (!editor) return null;
  const { doc, selection } = editor.state;
  const index = doc.resolve(selection.from).index(0);
  let start = -1;
  let level = 0;
  for (let i = index; i >= 0; i -= 1) {
    const node = doc.child(i);
    if (node.type.name === "heading") {
      start = i;
      level = Number(node.attrs.level);
      break;
    }
  }
  let end = doc.childCount;
  for (let i = Math.max(start, index) + 1; i < doc.childCount; i += 1) {
    const node = doc.child(i);
    if (node.type.name === "heading" && Number(node.attrs.level) <= (level || 6)) {
      end = i;
      break;
    }
  }
  const first = Math.max(start, 0);
  let from = 0;
  for (let i = 0; i < first; i += 1) from += doc.child(i).nodeSize;
  let to = from;
  for (let i = first; i < end; i += 1) to += doc.child(i).nodeSize;
  return { from, to, heading: start >= 0 ? doc.child(start).textContent : "the opening" };
}

/**
 * The AI tab: one-click asks about the draft, a conversation that sees the draft (and the
 * site, through retrieval), and the cards an answer becomes when it can be applied (Editor
 * board "✦ AI"; EditorParts "AI · titles").
 */
export function AiTab({ session, onAction, onPublish }: { session: EditorSession; onAction: (check: Check) => void; onPublish: () => void }) {
  const { editor, renderer, chat, chatBusy, sendChat, fields, setField, stats, aiModel } = session;
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState("");
  const thread = useRef<HTMLDivElement>(null);

  useEffect(() => {
    thread.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [chat.length, chatBusy, card]);

  const run = (task: () => Promise<void>) => {
    setBusy(true);
    task()
      .catch(session.aiFailed)
      .finally(() => setBusy(false));
  };

  const suggestTitles = () =>
    run(async () => {
      const answer = await session.ask(
        "Suggest three titles for this document, one per line, each followed by ' — ' and one or two words on what makes it different (shorter, clearer, SEO). No numbering, no quotes.",
        fields.title || "(untitled)",
      );
      const options = answer
        .split("\n")
        .map((line) => line.replace(/^[\s\-*\d.]+/, "").trim())
        .filter(Boolean)
        .slice(0, 3)
        .map((line) => {
          const [title, note = ""] = line.split(/\s+—\s+|\s+-\s+/);
          return { title: title.replace(/^["“]|["”]$/g, ""), note };
        });
      setCard({ kind: "titles", options, picked: 0 });
    });

  const writeSummary = () =>
    run(async () => {
      const summary = await draftSummary(session);
      if (!summary) return;
      setField("summary", summary);
      session.notify({ icon: "✦", tone: "var(--vio)", text: "Summary written", detail: `${summary.length} / 160 characters` });
    });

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
    { label: "Suggest 3 titles", go: suggestTitles, tone: "var(--vio)" },
    { label: "Write the summary", go: writeSummary },
    {
      label: "Posts to link",
      go: () =>
        void sendChat(
          "Which of my other posts and wiki pages should this draft link to, and where? Name each page and the sentence it belongs after.",
          "Posts to link",
        ),
    },
    {
      label: "Check the code claims",
      go: () =>
        void sendChat(
          "Check the technical claims and the code in this draft. List anything wrong or misleading, quoting the sentence or line, and say what is right instead.",
          "Check the code claims",
        ),
    },
    {
      label: "Suggest an outline",
      go: () =>
        void sendChat(
          "Suggest an outline for this draft: the headings in order, each with one line on what it should cover. Point out sections that are missing or out of order.",
          "Suggest an outline",
        ),
    },
    { label: "Tighten section", go: tightenSection },
    { label: "Continue writing", go: continueFromCursor },
    { label: "Review the whole draft", go: () => setCard({ kind: "review", run: Date.now() }), tone: "var(--vio)" },
    { label: "Suggest links", go: () => setCard({ kind: "links", run: Date.now() }), tone: "var(--vio)" },
    { label: "Check metadata", go: () => setCard({ kind: "metadata", run: Date.now() }), tone: "var(--vio)" },
    ...(Object.keys(READERS) as ReviewReader[]).map((reader) => ({ label: READERS[reader].chip, go: () => setCard({ kind: "reader", run: Date.now(), reader }), tone: "var(--vio)" })),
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
        {chat.map((turn, index) => (
          <div key={index} className={`k-msg ${turn.role}`}>
            {turn.text}
            {turn.sources && turn.sources.length > 0 && (
              <div className="k-src">
                {turn.sources.map((source) => (
                  <a key={source.slug} href={tabHref(source.slug)}>
                    {source.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}

        {card?.kind === "titles" && (
          <div className="k-ai-card">
            <div className="h">Suggest 3 titles</div>
            <div style={{ display: "grid", gap: 6 }}>
              <button className={`ly-it${card.picked === -1 ? " on" : ""}`} type="button" onClick={() => setCard({ ...card, picked: -1 })}>
                <div className="ly-itt">
                  <h5>{fields.title || "Untitled"}</h5>
                  <span>current</span>
                </div>
              </button>
              {card.options.map((option, index) => (
                <button
                  key={option.title}
                  className={`ly-it${card.picked === index ? " on" : ""}`}
                  type="button"
                  style={card.picked === index ? ({ "--c": "var(--vio)" } as CSSProperties) : undefined}
                  onClick={() => setCard({ ...card, picked: index })}
                >
                  <div className="ly-itt">
                    <h5>{option.title}</h5>
                    <span>{option.note}</span>
                  </div>
                </button>
              ))}
            </div>
            <div className="k-ai-acts">
              <button
                className="go"
                type="button"
                onClick={() => {
                  const picked = card.options[card.picked];
                  if (picked) setField("title", picked.title);
                  setCard(null);
                }}
              >
                Use selected
              </button>
              <button type="button" disabled={busy} onClick={suggestTitles}>
                More
              </button>
              <button type="button" onClick={() => setCard(null)}>
                Discard
              </button>
            </div>
          </div>
        )}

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
        {card?.kind === "report" && <ReportCard key={card.run} session={session} onAction={onAction} onPublish={onPublish} onClose={() => setCard(null)} />}
        {card?.kind === "review" && <ReviewCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "links" && <LinksCard key={card.run} session={session} onClose={() => setCard(null)} />}
        {card?.kind === "reader" && <ReviewCard key={card.run} session={session} reader={card.reader} onClose={() => setCard(null)} />}

        {session.toolCard?.kind === "define" && <DefineCard key={session.toolCard.run} session={session} term={session.toolCard.term} after={session.toolCard.after} onClose={() => session.showToolCard(null)} />}

        {(chatBusy || busy) && (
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
        <textarea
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
        Context: this draft · {stats.links} linked page{stats.links === 1 ? "" : "s"}
        {aiModel ? ` · ${aiModel}` : ""}
      </span>
    </div>
  );
}
