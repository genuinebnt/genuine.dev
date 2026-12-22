"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { COVER_FAMILIES, COVER_LIBRARY, FAMILY_LABELS, groupsOf, type CoverVariant } from "../../lib/cover/library";
import { COVER_INSTRUCTION, COVER_OPTIONS, coverBriefText, coverPromptText, parseCoverAnswer } from "../../lib/cover/ai";
import { fieldProps } from "../../lib/fieldKinds";
import { hashText, type CoverSpec } from "../../lib/cover/spec";
import { readMarkdown, suggestCovers, type CoverContext } from "../../lib/cover/suggest";
import { topicColor } from "../../lib/topic";
import { Select } from "../ui/Select";
import { Typeahead } from "../ui/Typeahead";
import type { EditorSession } from "../editor/useEditorSession";
import { useDefaultCover } from "../../lib/useDefaultCover";
import { CoverArt } from "./CoverArt";

const ALL = "all";
const AUTO_GENERATE_MIN_WORDS = 60;
/** Posts the AI has already been asked about this page load, so reopening the panel doesn't spend again. */
const askedAlready = new Set<string>();

type Proposal = { spec: CoverSpec; reason: string };

const specFor = (slug: string, id: string): CoverSpec => ({ motif: id, seed: hashText(`${slug}|${id}`) });

const whenSeen = new WeakMap<Element, () => void>();
let sightings: IntersectionObserver | null = null;

/** Runs `onSeen` once, when `element` first comes near the visible area. One observer serves every tile. */
function watchUntilSeen(element: Element, onSeen: () => void) {
  sightings ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        sightings?.unobserve(entry.target);
        whenSeen.get(entry.target)?.();
        whenSeen.delete(entry.target);
      }
    },
    { rootMargin: "160px" },
  );
  whenSeen.set(element, onSeen);
  sightings.observe(element);
  return () => {
    sightings?.unobserve(element);
    whenSeen.delete(element);
  };
}

/** A tile draws its animation only once scrolled near: the catalogue holds hundreds and the panel opens with them all in the list. */
function Tile({ spec, label, note, on, onPick }: { spec: CoverSpec; label: string; note?: string; on: boolean; onPick: () => void }) {
  const frame = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => (frame.current && !seen ? watchUntilSeen(frame.current, () => setSeen(true)) : undefined), [seen]);
  return (
    <button type="button" className="cva-item" aria-pressed={on} onClick={onPick} data-tip={note}>
      <span ref={frame} className={`cva-tile${on ? " on" : ""}`}>
        {seen && <CoverArt spec={spec} />}
      </span>
      <span>{label}</span>
    </button>
  );
}

/**
 * The Document tab's cover animation section. With an AI provider it proposes a motif from the
 * article's content for one-click accept or regenerate; without one, the author picks from
 * rule-based suggestions or the full catalogue. Nothing chosen means the automatic pick.
 */
export function CoverSelector({ session }: { session: EditorSession }) {
  const { fields, setField, topics, aiModel, ask, aiFailed, markdown } = session;
  const [round, setRound] = useState(0);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(ALL);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState(false);
  // What the author wants the picture to be about; only text for the model, never saved with the post.
  const [brief, setBrief] = useState("");

  const topic = topics.find((entry) => entry.key === fields.topic);
  const color = topicColor(fields.topic);
  const body = markdown();
  const context: CoverContext = useMemo(
    () => ({
      slug: fields.slug || "draft",
      title: fields.title,
      summary: fields.summary,
      tags: fields.tags.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean),
      topic: fields.topic,
      topicCover: topic?.cover,
      ...readMarkdown(body),
    }),
    [fields.slug, fields.title, fields.summary, fields.tags, fields.topic, topic?.cover, body],
  );
  const suggestions = useMemo(() => suggestCovers(context, 4, round), [context, round]);
  const glyph = fields.glyph.trim();
  const subject = useMemo(
    () => ({ slug: context.slug, title: context.title, summary: context.summary, metadata: { topic: context.topic, tags: context.tags, ...(glyph && { glyph }) } }),
    [context, glyph],
  );
  const automatic = useDefaultCover(subject);
  const shown = fields.cover ?? automatic;

  const generate = async (avoid?: string) => {
    setBusy(true);
    try {
      const asked = coverBriefText(brief);
      const text = `${coverPromptText(context)}${asked ? `\n\n${asked}` : ""}${avoid ? `\n\nAlready proposed: ${avoid}. Prefer a different animation if another is equally apt.` : ""}\n\n${COVER_OPTIONS}`;
      const answer = parseCoverAnswer(await ask(COVER_INSTRUCTION, text));
      if (answer) setProposal(answer);
      else aiFailed(new Error("The AI did not return a valid cover animation"));
    } catch (error) {
      aiFailed(error);
    } finally {
      setBusy(false);
    }
  };

  const wordCount = context.body.split(/\s+/).filter(Boolean).length;
  useEffect(() => {
    if (!aiModel || fields.cover || proposal || askedAlready.has(context.slug) || wordCount < AUTO_GENERATE_MIN_WORDS) return;
    askedAlready.add(context.slug);
    void generate();
    // Runs once per post when the panel opens; `generate` closes over current fields on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiModel, wordCount >= AUTO_GENERATE_MIN_WORDS]);

  const pick = (spec: CoverSpec) => {
    setField("cover", spec);
    setProposal(null);
  };

  const needle = query.trim().toLowerCase();
  const [familyFilter, groupFilter] = group.split("|");
  const matches = (entry: CoverVariant) =>
    (group === ALL || (entry.family === familyFilter && (!groupFilter || entry.group === groupFilter))) &&
    (!needle || [entry.label, entry.idea, entry.group, ...entry.terms].some((text) => text.toLowerCase().includes(needle)));
  const searchTerms = useMemo(() => [...new Set(COVER_LIBRARY.flatMap((entry) => [entry.label, ...entry.terms]))].sort().map((value) => ({ value })), []);
  const groupOptions = [
    { value: ALL, label: "All groups" },
    ...COVER_FAMILIES.flatMap((family) => [
      { value: family, label: FAMILY_LABELS[family] },
      ...groupsOf(family).map((name) => ({ value: `${family}|${name}`, label: `${FAMILY_LABELS[family]} · ${name}` })),
    ]),
  ];

  return (
    <div id="ed-f-coverart" tabIndex={-1} className="cva-sel" style={{ "--c": color } as CSSProperties}>
      <div className="cva-now">
        <span className="cva-tile big">{shown && <CoverArt spec={shown} />}</span>
        <div>
          <b>{COVER_LIBRARY.find((entry) => entry.id === shown?.motif)?.label ?? "Automatic cover"}</b>
          <span className="k-help">{fields.cover ? "Chosen for this article." : "Picked from what the article is about. Choose one to keep it."}</span>
          {fields.cover && <button type="button" className="k-btn xs ghost" onClick={() => setField("cover", null)}>Use automatic cover</button>}
        </div>
      </div>

      {aiModel ? (
        <>
        <div className="ea-ins">
          <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
          </svg>
          <input
            {...fieldProps("chat")}
            className="ea-in"
            aria-label="What the cover should show"
            placeholder="What should it show? For example “something about queues”"
            maxLength={300}
            value={brief}
            onChange={(event) => setBrief(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!busy) void generate(proposal?.spec.motif);
            }}
          />
          <kbd>↵</kbd>
        </div>
        <span className="k-help">Optional. Say what the picture should be about; the choice is still made from the catalogue below.</span>
        <div className="cva-ai">
          {proposal ? (
            <>
              <Tile spec={proposal.spec} label={COVER_LIBRARY.find((entry) => entry.id === proposal.spec.motif)?.label ?? ""} note={proposal.reason} on={false} onPick={() => pick(proposal.spec)} />
              <div>
                <span className="k-help">✦ {proposal.reason}</span>
                <div className="cva-actions">
                  <button type="button" className="k-btn xs" onClick={() => pick(proposal.spec)}>Use this</button>
                  <button type="button" className="k-btn xs ghost" disabled={busy} onClick={() => void generate(proposal.spec.motif)}>{busy ? "Thinking…" : "Regenerate"}</button>
                </div>
              </div>
            </>
          ) : (
            <button type="button" className="k-btn xs" disabled={busy} onClick={() => void generate()}>{busy ? "Reading the article…" : "✦ Generate from the article"}</button>
          )}
        </div>
        </>
      ) : (
        <span className="k-help">No AI provider is set up; pick from the suggestions or the catalogue below.</span>
      )}

      <div className="cva-head">
        <span className="k-fld-l">Suggested for this article</span>
        <button type="button" className="k-btn xs ghost" onClick={() => setRound((current) => current + 1)}>Shuffle</button>
      </div>
      <div className="cva-pick">
        {suggestions.map(({ spec, reason }) => (
          <Tile key={`${spec.motif}-${spec.seed}`} spec={spec} label={COVER_LIBRARY.find((entry) => entry.id === spec.motif)?.label ?? spec.motif} note={reason} on={fields.cover?.motif === spec.motif && fields.cover.seed === spec.seed} onPick={() => pick(spec)} />
        ))}
      </div>

      <span className="k-fld-l">All animations</span>
      <div className="cva-filter">
        <Typeahead className="k-inp" placeholder="Search by idea, e.g. heap, raft, rsa" aria-label="Search animations" value={query} onChange={setQuery} items={searchTerms} />
        <Select ariaLabel="Animation group" value={group} onChange={setGroup} options={groupOptions} />
      </div>
      <div className="cva-scroll">
        {COVER_FAMILIES.map((family) => {
          const entries = COVER_LIBRARY.filter((entry) => entry.family === family && matches(entry));
          if (!entries.length) return null;
          return (
            <section key={family}>
              <h4 className="k-eyebrow">{FAMILY_LABELS[family]}</h4>
              <div className="cva-pick">
                {entries.map((entry) => {
                  const spec = specFor(context.slug, entry.id);
                  return <Tile key={entry.id} spec={spec} label={entry.label} note={entry.idea} on={fields.cover?.motif === entry.id} onPick={() => pick(spec)} />;
                })}
              </div>
            </section>
          );
        })}
        {!COVER_LIBRARY.some(matches) && <span className="k-help">Nothing matches “{query}”.</span>}
      </div>
    </div>
  );
}
