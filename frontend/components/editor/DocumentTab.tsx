"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { DateTimeField } from "@/components/ui/DateTimeField";
import { NumberField } from "@/components/ui/NumberField";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { useMemo, useState, type CSSProperties } from "react";
import { runAction } from "../../lib/actions/registry";
import type { FormValues } from "../../lib/admin/editWithAi";
import { pathPrefix, slugify } from "../../lib/editor/address";
import { documentSettings, fieldId } from "../../lib/editor/documentSettings";
import { toList } from "../../lib/editor/formState";
import { missingBeforePublish } from "../../lib/editor/readiness";
import { suggestTags } from "../../lib/editor/tagSuggestions";
import { adminMetadata, docWiki, postTags, CTF_DIFFICULTIES, POST_LEVELS } from "../../lib/metadata";
import { plural } from "../../lib/plural";
import { CARD_TITLE_MAX } from "../../lib/socialCard";
import FillBar from "../ui/FillBar";
import { draftSummary } from "./aiTasks";
import { ChipField } from "./ChipField";
import { CoverCard } from "./CoverCard";
import { DocumentAsk } from "./DocumentAsk";
import { Fold } from "./Fold";
import { MaturityField } from "./MaturityField";
import { MoreLikeThis } from "./MoreLikeThis";
import { Popover } from "./Popover";
import { Property } from "./Property";
import { SearchResultPreview, SharedLinkPreview } from "./ReaderPreviews";
import { ReadyCard } from "./ReadyCard";
import { ReferencesFold } from "./ReferencesFold";
import { showField } from "./showSetting";
import { topicColor } from "../../lib/topic";
import type { EditorSession } from "./useEditorSession";
import { usePasses } from "./usePasses";
import { useSetField } from "./useSetField";
import { FestivalLayer } from "../FestivalLayer";

/** What a search result shows of a description before it is cut. */
const DESCRIPTION_LIMIT = 160;
/** How much of the draft a change asked of the assistant carries as background: enough for a summary or tags, not the whole post. */
const CONTEXT_CHARS = 12_000;
const TAGS_OFFERED = 3;
/** A post with this many tags is described; offering more would only add noise. */
const ENOUGH_TAGS = 3;
const MAX_READ_FIRST = 4;
/** A series longer than this, or of one part, is its number alone. */
const MAX_PIPS = 16;
const KINDS = [
  { value: "post", label: "Post", icon: <path d="M4 2h5.5L12 4.5V14H4zM6.5 7.5h3M6.5 10h3" /> },
  { value: "til", label: "TIL", icon: <path d="M6 12h4M6.5 14h3M8 2a4 4 0 0 1 2.3 7.3c-.4.3-.5.7-.5 1.2H6.2c0-.5-.1-.9-.5-1.2A4 4 0 0 1 8 2" /> },
  { value: "wiki", label: "Wiki", icon: <path d="M8 4c-1.6-1.2-3.6-1.5-6-1.2v9.4c2.4-.3 4.4 0 6 1.2 1.6-1.2 3.6-1.5 6-1.2V2.8C11.6 2.5 9.6 2.8 8 4zM8 4v9.4" /> },
  { value: "page", label: "Page", icon: <path d="M2.5 3h11v10h-11zM2.5 6h11" /> },
];
const CTF_CATEGORIES = ["pwn", "web", "crypto", "reversing", "forensics", "misc", "osint", "hardware"];

const capitalised = (word: string) => word[0].toUpperCase() + word.slice(1);

const Chevron = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="m3 4.5 3 3 3-3" />
  </svg>
);

/** How long a text is against what readers are shown of it: a line that fills, and turns once it runs over. */
const Length = ({ of, limit }: { of: string; limit: number }) => (
  <span className={`ed-len${of.length > limit ? " over" : ""}`}>
    <FillBar fraction={of.length / limit} color={of.length > limit ? "var(--warn)" : "var(--grn)"} />
    {`${of.length} / ${limit}`}
  </span>
);

/**
 * The Document tab: the document's cover, whether it can go out, and everything it carries as cards of rows. What every document
 * needs, and how readers will meet it, is always in sight; the rest waits in sections that say what they hold.
 */
export function DocumentTab({ session }: { session: EditorSession }) {
  const { fields } = session;
  const settings = useMemo(() => documentSettings({ kind: fields.kind, status: fields.status, hasPicture: fields.coverImage !== null }), [fields.kind, fields.status, fields.coverImage]);
  const passes = usePasses(session);
  const openChecks = () => void runAction("editor.openPanel", { panel: "checks" });
  const missing = missingBeforePublish({ kind: fields.kind, summary: fields.summary, topic: fields.topic, tagCount: toList(fields.tags).length, coverImage: fields.coverImage, coverAlt: fields.coverAlt });

  const values: FormValues = {
    title: fields.title,
    summary: fields.summary,
    tags: fields.tags,
    meta_description: fields.metaDescription,
    share_title: fields.ogTitle,
    ...(fields.coverImage ? { cover_alt: fields.coverAlt } : {}),
  };
  const takeAnswer = (changes: FormValues) => {
    const taken = {
      ...(changes.title !== undefined && { title: changes.title }),
      ...(changes.summary !== undefined && { summary: changes.summary }),
      ...(changes.tags !== undefined && { tags: changes.tags }),
      ...(changes.meta_description !== undefined && { metaDescription: changes.meta_description }),
      ...(changes.share_title !== undefined && { ogTitle: changes.share_title }),
      ...(changes.cover_alt !== undefined && { coverAlt: changes.cover_alt }),
    };
    const count = Object.keys(taken).length;
    if (count > 0) session.takeFields(taken, { text: `${plural(count, "field")} updated` });
  };

  return (
    <div className="ed-sheet">
      <CoverCard session={session} />
      <ReadyCard
        session={session}
        passes={passes}
        missing={missing}
        onJump={(item) => showField(item.field)}
        onOpen={openChecks}
        onPass={(pass) => {
          passes.dispatch({ type: "pick", pass });
          openChecks();
        }}
      />
      <DocumentAsk settings={settings} values={values} onChange={takeAnswer} context={() => session.markdown().slice(0, CONTEXT_CHARS)} />
      <Essentials session={session} missing={new Set(missing.map((item) => item.field))} />
      <HowReadersMeetIt session={session} />
      <div className="ed-group">
        {fields.kind === "post" && <ForReaders session={session} />}
        <PlanAndPublish session={session} />
        <SearchAndSharing session={session} />
        {fields.kind === "post" && <ReferencesFold session={session} />}
        {fields.kind === "post" && <CtfWriteUp session={session} />}
        <MoreLikeThis session={session} />
      </div>
      <FestivalLayer />
    </div>
  );
}

/** What every document needs: where it is read, what it is, and how it is described. */
function Essentials({ session, missing }: { session: EditorSession; missing: Set<string> }) {
  const { fields, docs, slugTaken } = session;
  const setField = useSetField();
  const [writing, setWriting] = useState(false);
  const tags = useMemo(() => toList(fields.tags), [fields.tags]);
  const others = useMemo(
    () =>
      docs
        .filter((doc) => doc.slug !== session.initial.slug)
        .map((doc) => {
          const metadata = adminMetadata(doc);
          return { topic: String(metadata.topic ?? ""), tags: postTags(metadata) };
        }),
    [docs, session.initial.slug],
  );
  const knownTags = useMemo(() => [...new Set(others.flatMap((doc) => doc.tags))].sort().map((value) => ({ value })), [others]);
  const offered = useMemo(() => (tags.length >= ENOUGH_TAGS ? [] : suggestTags({ topic: fields.topic, tags }, others, TAGS_OFFERED)), [fields.topic, tags, others]);

  const writeSummary = () => {
    setWriting(true);
    draftSummary(session)
      .then((summary) => summary && session.takeFields({ summary }, { text: "Summary written" }))
      .catch(session.aiFailed)
      .finally(() => setWriting(false));
  };

  return (
    <>
      <KindPicker kind={fields.kind} onChange={(kind) => setField("kind", kind)} />
      <div className="ed-group">
        <TopicProperty session={session} missing={missing.has("topic")} />
        {fields.kind === "post" && <SeriesProperty session={session} />}
        {fields.kind === "wiki" && <WikiPlace session={session} />}
        <Property icon="tags" tall label="Tags" htmlFor={fieldId("tags")} missing={missing.has("tags")}>
          <ChipField id={fieldId("tags")} label="Add a tag" placeholder="Add tags" values={tags} items={knownTags} offers={offered} onChange={(next) => setField("tags", next.join(", "))} />
        </Property>
      </div>
      <div className="ed-group">
        <Property
          icon="summary"
          label="Summary"
          htmlFor={fieldId("summary")}
          tall
          missing={missing.has("summary")}
          end={
            <button type="button" className="ed-prop-ai" disabled={writing || !session.aiModel} data-tip={session.aiModel ? undefined : (session.aiReason ?? undefined)} onClick={writeSummary}>
              {writing ? "✦ Writing…" : "✦ Write it"}
            </button>
          }
        >
          <textarea {...areaProps("text")} id={fieldId("summary")} className="k-inp" rows={2} placeholder="One or two lines, shown in lists, feeds and search results" value={fields.summary} onChange={(event) => setField("summary", event.target.value)} />
          <Length of={fields.summary} limit={DESCRIPTION_LIMIT} />
        </Property>
        <Property
          icon="address"
          label="Address"
          htmlFor={fieldId("slug")}
          tall
          tip="Left empty, it follows the title."
          end={slugTaken ? <span className="ed-word bad">Taken by another document</span> : fields.slug && <span className="ed-word ok">✓ Free to use</span>}
        >
          <span className="ed-addr">
            <span>{pathPrefix(fields.kind)}</span>
            <input
              {...fieldProps("slug")}
              id={fieldId("slug")}
              className="k-inp mono"
              aria-invalid={slugTaken || undefined}
              value={fields.slug}
              placeholder={slugify(fields.title) || "from-the-title"}
              onChange={(event) => setField("slug", slugify(event.target.value) + (event.target.value.endsWith("-") ? "-" : ""))}
            />
          </span>
        </Property>
      </div>
    </>
  );
}

/** What the document is, one press away. The chosen one carries the id, so finding "Kind" by name lands on it. */
function KindPicker({ kind, onChange }: { kind: string; onChange: (kind: string) => void }) {
  return (
    <div className="k-seg wide ed-kinds" role="group" aria-label="Kind">
      {KINDS.map(({ value, label, icon }) => (
        <button key={value} id={value === kind ? "ed-f-kind" : undefined} type="button" aria-pressed={value === kind} className={value === kind ? "on" : ""} onClick={() => onChange(value)}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icon}
          </svg>
          {label}
        </button>
      ))}
    </div>
  );
}

/** The document as a search result and as a shared link, drawn from what is typed. */
function HowReadersMeetIt({ session }: { session: EditorSession }) {
  const { fields } = session;
  const [shown, setShown] = useState<"search" | "link">("search");
  return (
    <section className="ed-group ed-meet" aria-label="How readers find it">
      <div className="k-seg wide" role="tablist" aria-label="Preview">
        <button type="button" role="tab" aria-selected={shown === "search"} className={shown === "search" ? "on" : ""} onClick={() => setShown("search")}>
          In search
        </button>
        <button type="button" role="tab" aria-selected={shown === "link"} className={shown === "link" ? "on" : ""} onClick={() => setShown("link")}>
          When shared
        </button>
      </div>
      {shown === "search" ? <SearchResultPreview fields={fields} /> : <SharedLinkPreview fields={fields} />}
    </section>
  );
}

function TopicProperty({ session, missing }: { session: EditorSession; missing: boolean }) {
  const { fields, topics } = session;
  const setField = useSetField();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const topic = topics.find((candidate) => candidate.key === fields.topic);
  const choose = (key: string) => {
    setField("topic", key);
    setAnchor(null);
  };
  return (
    <Property icon="topic" tone={fields.topic ? topicColor(fields.topic) : undefined} label="Topic" htmlFor={fieldId("topic")} missing={missing}>
      <button id={fieldId("topic")} className="k-selbtn" type="button" aria-haspopup="true" aria-expanded={anchor !== null} aria-label={`Topic: ${topic?.label ?? (fields.topic || "none")}`} onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}>
        {fields.topic ? (
          <span className="tx">{topic?.label ?? fields.topic}</span>
        ) : (
          <span className="none">Pick a topic</span>
        )}
        <Chevron />
      </button>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} className="ed-list" menu="Topic">
          <button type="button" role="menuitemradio" aria-checked={!fields.topic} className={fields.topic ? "" : "on"} onClick={() => choose("")}>
            No topic
          </button>
          {topics.map((option) => (
            <button key={option.key} type="button" role="menuitemradio" aria-checked={option.key === fields.topic} className={option.key === fields.topic ? "on" : ""} onClick={() => choose(option.key)}>
              <span className="dot" style={{ "--c": option.color } as CSSProperties} />
              {option.label}
            </button>
          ))}
        </Popover>
      )}
    </Property>
  );
}

function SeriesProperty({ session }: { session: EditorSession }) {
  const { fields, series } = session;
  const setField = useSetField();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const part = Number(fields.seriesPart) || 0;
  const parts = Math.max(part, series.find((option) => option.name === fields.seriesName)?.parts.length ?? 0);
  const choose = (seriesName: string, seriesPart: string) => {
    void runAction("editor.setFields", { fields: { seriesName, seriesPart, ...(seriesName ? {} : { seriesLabel: "" }) } });
    setAnchor(null);
  };
  return (
    <>
      <Property icon="series" label="Series" htmlFor="ed-f-series">
        <button id="ed-f-series" className="k-selbtn" type="button" aria-haspopup="true" aria-expanded={anchor !== null} aria-label={`Series: ${fields.seriesName || "none"}`} onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}>
          <span className={fields.seriesName ? "tx" : "none"}>{fields.seriesName || "Not in a series"}</span>
          <Chevron />
        </button>
        {anchor && (
          <Popover anchor={anchor} onClose={() => setAnchor(null)} className="ed-list" menu="Series">
            <button type="button" role="menuitemradio" aria-checked={!fields.seriesName} className={fields.seriesName ? "" : "on"} onClick={() => choose("", "")}>
              Not in a series
            </button>
            {series.map((option) => (
              <button
                key={option.slug}
                type="button"
                role="menuitemradio"
                aria-checked={option.name === fields.seriesName}
                className={option.name === fields.seriesName ? "on" : ""}
                onClick={() => choose(option.name, (option.parts.find((part) => part.slug === fields.slug)?.part ?? option.parts.length + 1).toString())}
              >
                {option.name}
                <kbd>{option.parts.length}</kbd>
              </button>
            ))}
          </Popover>
        )}
      </Property>
      {fields.seriesName && (
        <div className="ed-series-part">
          {parts > 1 && parts <= MAX_PIPS && (
            <span className="ed-pips" aria-hidden="true">
              {Array.from({ length: parts }, (_, index) => (
                <i key={index} className={index + 1 === part ? "on" : index + 1 < part ? "was" : ""} />
              ))}
            </span>
          )}
          <Property label="Part" htmlFor="ed-f-part">
            <NumberField id="ed-f-part" ariaLabel="Part" min={1} value={fields.seriesPart} onChange={(next) => setField("seriesPart", next)} />
          </Property>
          <Property label="Short name" htmlFor="ed-f-part-label">
            <input {...fieldProps("text")} id="ed-f-part-label" className="k-inp" placeholder="None" aria-label="Part label" value={fields.seriesLabel} onChange={(event) => setField("seriesLabel", event.target.value)} />
          </Property>
        </div>
      )}
    </>
  );
}

function WikiPlace({ session }: { session: EditorSession }) {
  const { fields, docs } = session;
  const setField = useSetField();
  const book = fields.wikiBook.trim();
  const pages = useMemo(() => docs.filter((doc) => doc.kind === "wiki").map((doc) => ({ slug: doc.slug, title: doc.title, place: docWiki(adminMetadata(doc)) })), [docs]);
  const books = pages.filter((page) => page.place?.parent === null).sort((a, b) => a.title.localeCompare(b.title));
  const chapters = book ? pages.filter((page) => page.slug !== fields.slug && page.place?.book === book) : [];
  const asOptions = (list: typeof pages) => list.map((page) => ({ value: page.slug, label: page.title }));
  return (
    <>
      <Property icon="book" label="Book" htmlFor="ed-f-book" tip="The order within a book is set on the Wiki page.">
        <Select id="ed-f-book" ariaLabel="Book" value={fields.wikiBook} onChange={(wikiBook) => void runAction("editor.setFields", { fields: { wikiBook, wikiParent: "" } })} options={[{ value: "", label: "Starts a new book" }, ...asOptions(books)]} />
      </Property>
      {book && (
        <Property label="Under" htmlFor="ed-f-parent">
          <Select id="ed-f-parent" ariaLabel="Parent chapter" value={fields.wikiParent} onChange={(parent) => setField("wikiParent", parent)} options={[{ value: "", label: "Top level" }, ...asOptions(chapters)]} />
        </Property>
      )}
    </>
  );
}

function ForReaders({ session }: { session: EditorSession }) {
  const { fields, docs } = session;
  const setField = useSetField();
  const readFirst = useMemo(() => toList(fields.readFirst), [fields.readFirst]);
  const published = useMemo(
    () => docs.filter((doc) => doc.status === "published" && (doc.kind === "post" || doc.kind === "wiki") && doc.slug !== session.initial.slug).map((doc) => ({ value: doc.slug, label: doc.title, keywords: [doc.slug] })),
    [docs, session.initial.slug],
  );
  const hint = [fields.level && capitalised(fields.level), fields.maturity && capitalised(fields.maturity), readFirst.length > 0 && `${readFirst.length} to read first`].filter(Boolean).join(" · ");
  return (
    <Fold id="readers" icon="readers" title="For readers" hint={hint || "Level, maturity, what to read first"}>
      <Property label="Level" htmlFor="ed-f-level">
        <Select id="ed-f-level" ariaLabel="Level" value={fields.level} onChange={(level) => setField("level", level)} options={[{ value: "", label: "Not set" }, ...POST_LEVELS.map((level) => ({ value: level, label: capitalised(level) }))]} />
      </Property>
      <MaturityField session={session} />
      <Property label="Read first" htmlFor="ed-f-readfirst" tip="Up to four posts or wiki pages this one builds on, shown at the top.">
        <ChipField id="ed-f-readfirst" label="Add something to read first" placeholder="Find a post or page" values={readFirst} items={published} onlyKnown max={MAX_READ_FIRST} onChange={(next) => setField("readFirst", next.join(", "))} />
      </Property>
    </Fold>
  );
}

function PlanAndPublish({ session }: { session: EditorSession }) {
  const { fields } = session;
  const setField = useSetField();
  const isPost = fields.kind === "post";
  const plansDate = isPost && fields.status === "draft";
  const hint = [plansDate && fields.due && `Due ${fields.due}`, isPost && fields.emailSubscribers && "Emails subscribers", fields.featured && "On Home"].filter(Boolean).join(" · ");
  return (
    <Fold id="publish" icon="publish" title="Plan and publish" hint={hint || "Goal, email, Home"}>
      {plansDate && (
        <Property label="Due date" htmlFor="ed-f-due" tip="Your own deadline, shown on the Calendar. Nothing is published on it.">
          <DateTimeField id="ed-f-due" dateOnly compact clearable ariaLabel="Due date" value={fields.due} onChange={(due) => setField("due", due)} />
        </Property>
      )}
      <Property label="Word goal" htmlFor="ed-f-goal" tip="The status bar shows how far the draft is.">
        <NumberField id="ed-f-goal" ariaLabel="Word goal" placeholder="No goal" value={fields.wordGoal} onChange={(goal) => setField("wordGoal", goal)} />
      </Property>
      <div className="ed-prop-sw">
        {isPost && (
          <Switch id="ed-f-email" on={fields.emailSubscribers} onChange={(on) => setField("emailSubscribers", on)}>
            Email subscribers
          </Switch>
        )}
        <Switch id="ed-f-featured" on={fields.featured} onChange={(on) => setField("featured", on)}>
          Feature on Home
        </Switch>
        {fields.featured && (
          <a className="k-help" href="/admin/settings/featured" target="_blank" rel="noreferrer">
            Set its place on Home
          </a>
        )}
      </div>
    </Fold>
  );
}

function SearchAndSharing({ session }: { session: EditorSession }) {
  const { fields } = session;
  const setField = useSetField();
  const own = [fields.metaDescription, fields.ogTitle, fields.ogImage, fields.canonical].filter((value) => value.trim()).length;
  return (
    <Fold id="seo" icon="seo" title="Search and sharing" hint={fields.noindex ? "Hidden from search" : own ? `${own} of its own` : "Follows the title, summary and cover"}>
      <Property label="Description" htmlFor="ed-f-metaDescription" tall>
        <textarea {...areaProps("text")} id="ed-f-metaDescription" className="k-inp" rows={1} placeholder="Same as the summary" value={fields.metaDescription} onChange={(event) => setField("metaDescription", event.target.value)} />
        {fields.metaDescription && <Length of={fields.metaDescription} limit={DESCRIPTION_LIMIT} />}
      </Property>
      <Property label="Share title" htmlFor="ed-f-ogTitle">
        <input {...fieldProps("text")} id="ed-f-ogTitle" className="k-inp" placeholder="Same as the title" maxLength={CARD_TITLE_MAX} value={fields.ogTitle} onChange={(event) => setField("ogTitle", event.target.value)} />
      </Property>
      <Property label="Share image" htmlFor="ed-f-ogImage">
        <input {...fieldProps("url")} id="ed-f-ogImage" className="k-inp" placeholder="Same as the cover" value={fields.ogImage} onChange={(event) => setField("ogImage", event.target.value)} />
      </Property>
      <Property label="Canonical" htmlFor="ed-f-canonical" tip="Where this was first published, for a cross-post.">
        <input {...fieldProps("url")} id="ed-f-canonical" className="k-inp" placeholder="This site" value={fields.canonical} onChange={(event) => setField("canonical", event.target.value)} />
      </Property>
      <div className="ed-prop-sw">
        <Switch id="ed-f-noindex" on={fields.noindex} onChange={(on) => setField("noindex", on)}>
          Hide from search engines
        </Switch>
      </div>
    </Fold>
  );
}

function CtfWriteUp({ session }: { session: EditorSession }) {
  const { fields } = session;
  const setField = useSetField();
  return (
    <Fold id="ctf" icon="ctf" title="CTF write-up" hint={fields.ctfEvent || "Event, category, points"}>
      <Property label="Event" htmlFor="ed-f-ctfEvent">
        <input {...fieldProps("text")} id="ed-f-ctfEvent" className="k-inp" placeholder="picoCTF 2026" value={fields.ctfEvent} onChange={(event) => setField("ctfEvent", event.target.value)} />
      </Property>
      {fields.ctfEvent && (
        <>
          <Property label="Category" htmlFor="ed-f-ctfCategory">
            <Select id="ed-f-ctfCategory" ariaLabel="CTF category" creatable placeholder="Not set" value={fields.ctfCategory} onChange={(category) => setField("ctfCategory", category)} options={CTF_CATEGORIES.map((category) => ({ value: category, label: category }))} />
          </Property>
          <Property label="Difficulty" htmlFor="ed-f-ctfDifficulty">
            <Select id="ed-f-ctfDifficulty" ariaLabel="Difficulty" value={fields.ctfDifficulty} onChange={(difficulty) => setField("ctfDifficulty", difficulty)} options={[{ value: "", label: "Not set" }, ...CTF_DIFFICULTIES.map((difficulty) => ({ value: difficulty, label: difficulty }))]} />
          </Property>
          <Property label="Points" htmlFor="ed-f-ctfPoints">
            <NumberField id="ed-f-ctfPoints" ariaLabel="Points" placeholder="Not set" value={fields.ctfPoints} onChange={(points) => setField("ctfPoints", points)} />
          </Property>
          <Property label="Platform" htmlFor="ed-f-ctfPlatform">
            <input {...fieldProps("text")} id="ed-f-ctfPlatform" className="k-inp" placeholder="Not set" value={fields.ctfPlatform} onChange={(event) => setField("ctfPlatform", event.target.value)} />
          </Property>
        </>
      )}
    </Fold>
  );
}
