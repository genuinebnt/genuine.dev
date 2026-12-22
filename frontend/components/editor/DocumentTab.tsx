"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { POST_LEVELS } from "../../lib/metadata";
import { DateTimeField } from "@/components/ui/DateTimeField";
import { NumberField } from "@/components/ui/NumberField";
import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { failureReason, uploadImage } from "../../lib/admin/client";
import { IMAGE_ACCEPT, IMAGE_LIMITS_HINT, imageFileProblem } from "../../lib/admin/media";
import { adminMetadata, docWiki, postTags, CTF_DIFFICULTIES } from "../../lib/metadata";
import { topicColor } from "../../lib/topic";
import { SITE_URL } from "../../lib/site";
import { CARD_TITLE_MAX } from "../../lib/socialCard";
import { CoverFocusPicker } from "./CoverFocusPicker";
import { CoverSelector } from "../cover/CoverSelector";
import { Fold, FoldFilter, foldMatches, openFold, type FoldEntry } from "./Fold";
import { FOLD_OF_FIELD, missingBeforePublish, readinessOf, type Missing } from "../../lib/editor/readiness";
import { Typeahead } from "../ui/Typeahead";
import { MoreLikeThis } from "./MoreLikeThis";
import { ReferencesFold } from "./ReferencesFold";
import { Popover } from "./Popover";
import { TagInput } from "./TagInput";
import { draftSummary, fieldId } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";
import EditWithAi from "../admin/editAi/EditWithAi";
import type { FormValues } from "../../lib/admin/editWithAi";
import { Select } from "@/components/ui/Select";
import { MaturityField } from "./MaturityField";
import { runAction } from "../../lib/actions/registry";
import { useSetField } from "./useSetField";

const SUMMARY_LIMIT = 160;
/** How much of the draft a "Edit with AI" question carries as background: enough for a summary or tags, not the whole post. */
const CONTEXT_CHARS = 12_000;
const KINDS = [
  { id: "post", label: "Post" },
  { id: "til", label: "TIL" },
  { id: "wiki", label: "Wiki" },
  { id: "page", label: "Page" },
] as const;
const CTF_CATEGORIES = ["pwn", "web", "crypto", "reversing", "forensics", "misc", "osint", "hardware"];

/** The address a document is read at, before its slug. */
export function pathPrefix(kind: string): string {
  return kind === "post" ? "/writing/" : kind === "wiki" ? "/wiki/" : kind === "til" ? "/til/" : "/";
}

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const Chevron = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="m3 4.5 3 3 3-3" />
  </svg>
);

const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className="k-switch" onClick={() => onChange(!on)}>
    <span className="k-track" />
    {label}
  </button>
);

/**
 * The Document tab: where the document lives and how it's described (slug, kind, topic,
 * series, summary and its search preview), then everything else a document carries (tags,
 * cover, wiki placement, CTF facts, SEO) and the publish options (Editor board, "Document").
 */
export function DocumentTab({ session }: { session: EditorSession }) {
  const { fields, docs, topics, series, slugTaken } = session;
  const setField = useSetField();
  const [menu, setMenu] = useState<{ kind: "topic" | "series"; anchor: HTMLElement } | null>(null);
  // A second press of the button closes what the first one opened.
  const toggleMenu = (kind: "topic" | "series", anchor: HTMLElement) => setMenu((open) => (open?.kind === kind ? null : { kind, anchor }));
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const coverInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [sections, setSections] = useState<FoldEntry[]>([]);
  const register = useCallback((entry: FoldEntry) => {
    setSections((current) => [...current.filter((known) => known.id !== entry.id), entry]);
    return () => setSections((current) => current.filter((known) => known.id !== entry.id));
  }, []);
  const filter = useMemo(() => ({ query, register }), [query, register]);
  const sectionNames = useMemo(() => sections.map((section) => ({ value: section.title, keywords: section.keywords.split(" ").filter(Boolean) })).sort((a, b) => a.value.localeCompare(b.value)), [sections]);

  const knownTags = useMemo(() => {
    const all = new Set<string>();
    docs.forEach((doc) => postTags(adminMetadata(doc)).forEach((tag) => all.add(tag)));
    return [...all].sort();
  }, [docs]);
  const books = useMemo(
    () =>
      docs
        .filter((doc) => doc.kind === "wiki" && docWiki(adminMetadata(doc))?.parent === null)
        .map((doc) => ({ slug: doc.slug, title: doc.title }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [docs],
  );
  const chapters = useMemo(
    () =>
      fields.wikiBook.trim()
        ? docs
            .filter((doc) => doc.kind === "wiki" && doc.slug !== fields.slug && docWiki(adminMetadata(doc))?.book === fields.wikiBook.trim())
            .map((doc) => ({ slug: doc.slug, title: doc.title }))
        : [],
    [docs, fields.wikiBook, fields.slug],
  );

  const topic = topics.find((t) => t.key === fields.topic);
  const inSeries = series.find((s) => s.name.trim().toLowerCase() === fields.seriesName.trim().toLowerCase());
  const nextPart = (inSeries?.parts.filter((part) => part.slug !== fields.slug).length ?? 0) + 1;
  const tagList = fields.tags.split(",").map((tag) => tag.trim()).filter(Boolean);
  const prefix = pathPrefix(fields.kind);
  const slugHelp = !fields.slug
    ? { cls: "", text: `From the title: ${slugify(fields.title) || "…"}` }
    : slugTaken
      ? { cls: " err", text: "Taken by another document" }
      : { cls: " ok", text: "✓ available" };

  const missing = missingBeforePublish({ kind: fields.kind, summary: fields.summary, topic: fields.topic, tagCount: tagList.length, coverImage: fields.coverImage, coverAlt: fields.coverAlt });
  const ready = readinessOf(session.checks);
  const found = sections.filter((section) => foldMatches(section, query)).length;
  const jumpTo = (item: Missing) => {
    setQuery("");
    openFold(FOLD_OF_FIELD[item.field]);
    window.setTimeout(() => document.getElementById(fieldId(item.field))?.focus(), 0);
  };

  const documentValues: FormValues = {
    title: fields.title,
    summary: fields.summary,
    tags: fields.tags,
    meta_description: fields.metaDescription,
    share_title: fields.ogTitle,
    ...(fields.coverImage ? { cover_alt: fields.coverAlt } : {}),
  };
  const applyAi = (changes: FormValues) => {
    const taken = {
      ...(changes.title !== undefined && { title: changes.title }),
      ...(changes.summary !== undefined && { summary: changes.summary }),
      ...(changes.tags !== undefined && { tags: changes.tags }),
      ...(changes.meta_description !== undefined && { metaDescription: changes.meta_description }),
      ...(changes.share_title !== undefined && { ogTitle: changes.share_title }),
      ...(changes.cover_alt !== undefined && { coverAlt: changes.cover_alt }),
    };
    const count = Object.keys(taken).length;
    if (count > 0) session.takeFields(taken, { text: `${count} field${count === 1 ? "" : "s"} updated` });
  };

  const writeSummary = () => {
    setSummaryBusy(true);
    draftSummary(session)
      .then((summary) => summary && session.takeFields({ summary }, { text: "Summary written" }))
      .catch(session.aiFailed)
      .finally(() => setSummaryBusy(false));
  };

  const uploadCover = async (file: File) => {
    const problem = imageFileProblem(file);
    if (problem) return session.notify({ icon: "!", tone: "var(--bad)", text: problem });
    setCoverBusy(true);
    try {
      setField("coverImage", await uploadImage(file));
      setField("coverFocus", null);
    } catch (failure) {
      session.notify({ icon: "!", tone: "var(--bad)", text: failureReason(failure, "Couldn't upload the cover") });
    } finally {
      setCoverBusy(false);
    }
  };

  return (
    <div className="ed-ins ed-folds">
      <div className={`ed-rdy${ready.blockers || ready.advice ? "" : " ok"}`} data-tile="editor-ready">
        <b>{["Ready to publish", session.rendered === null ? "checking…" : ready.detail].filter(Boolean).join(" · ")}</b>
        {missing.length > 0 && (
          <div className="jumps">
            {missing.map((item) => (
              <button key={item.id} type="button" onClick={() => jumpTo(item)}>
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <EditWithAi kind="document" values={documentValues} onChange={applyAi} context={() => session.markdown().slice(0, CONTEXT_CHARS)} />
      <div className="ed-fsw" data-tile="editor-fold-search">
        <i aria-hidden="true">⌕</i>
        <Typeahead className="k-inp ed-fsearch" placeholder={sections.length ? `Search the ${sections.length} sections` : "Search the sections"} aria-label="Search the sections" value={query} onChange={setQuery} items={sectionNames} listsMatches />
      </div>
      {query.trim() !== "" && found === 0 && (
        <div className="ed-fnone">
          <span>No section matches “{query.trim()}”</span>
          <button type="button" className="k-btn xs" onClick={() => setQuery("")}>
            Clear search
          </button>
        </div>
      )}
      <FoldFilter.Provider value={filter}>
      <Fold id="address" title="Address" keywords="slug url path link" hint={`${prefix}${fields.slug || "…"}`}>
      <div className="k-fld">
        <label htmlFor={fieldId("slug")}>Slug</label>
        <div className="k-inpw">
          <span className="pre">{prefix}</span>
          <input {...fieldProps("slug")}
            id={fieldId("slug")}
            className="k-inp mono"
            style={{ "--pl": `${prefix.length * 7.2 + 16}px` } as CSSProperties}
            value={fields.slug}
            placeholder={slugify(fields.title)}
            onChange={(event) => setField("slug", slugify(event.target.value) + (event.target.value.endsWith("-") ? "-" : ""))}
          />
        </div>
        <span className={`k-help${slugHelp.cls}`}>{slugHelp.text}</span>
      </div>

      <div className="k-fld">
        <span className="k-fld-l">Kind</span>
        <div className="k-seg mono" style={{ width: "100%" }} role="group" aria-label="Kind">
          {KINDS.map((kind) => (
            <button key={kind.id} type="button" aria-pressed={fields.kind === kind.id} className={fields.kind === kind.id ? "on" : ""} onClick={() => setField("kind", kind.id)}>
              {kind.label}
            </button>
          ))}
        </div>
      </div>

      </Fold>

      <Fold id="describe" title="Describe" keywords="topic series summary description" hint={topic?.label ?? (fields.topic || undefined)}>
      <div className="k-fld">
        <span className="k-fld-l">Topic</span>
        <button id={fieldId("topic")} className="k-selbtn" type="button" style={{ width: "100%" }} aria-haspopup="true" aria-expanded={menu?.kind === "topic"} onClick={(event) => toggleMenu("topic", event.currentTarget)}>
          {fields.topic ? (
            <span className="tp" style={{ "--c": topicColor(fields.topic) } as CSSProperties}>
              {topic?.label ?? fields.topic}
            </span>
          ) : (
            <span className="cap">No topic</span>
          )}
          <Chevron />
        </button>
      </div>
      {menu?.kind === "topic" && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} className="ed-list" menu="Topic">
          <button type="button" role="menuitemradio" aria-checked={!fields.topic} className={fields.topic ? "" : "on"} onClick={() => (setField("topic", ""), setMenu(null))}>
            No topic
          </button>
          {topics.map((t) => (
            <button key={t.key} type="button" role="menuitemradio" aria-checked={t.key === fields.topic} className={t.key === fields.topic ? "on" : ""} onClick={() => (setField("topic", t.key), setMenu(null))}>
              <span className="dot" style={{ "--c": t.color } as CSSProperties} />
              {t.label}
            </button>
          ))}
        </Popover>
      )}

      {fields.kind === "post" && (
        <div className="k-fld">
          <span className="k-fld-l">Series</span>
          <button className="k-selbtn" type="button" style={{ width: "100%" }} aria-haspopup="true" aria-expanded={menu?.kind === "series"} onClick={(event) => toggleMenu("series", event.currentTarget)}>
            {fields.seriesName ? `${fields.seriesName} · part ${fields.seriesPart || nextPart}` : <span className="cap">Not in a series</span>}
            <Chevron />
          </button>
          {fields.seriesName && (
            <div style={{ display: "flex", gap: 6 }}>
              <NumberField ariaLabel="Part" min={1} width={72} value={fields.seriesPart} onChange={(part) => setField("seriesPart", part)} />
              <input {...fieldProps("text")} className="k-inp" placeholder="Part label, e.g. reclaim" aria-label="Part label" value={fields.seriesLabel} onChange={(event) => setField("seriesLabel", event.target.value)} />
            </div>
          )}
        </div>
      )}
      {menu?.kind === "series" && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} className="ed-list" menu="Series">
          <button type="button" role="menuitemradio" aria-checked={!fields.seriesName} className={fields.seriesName ? "" : "on"} onClick={() => (runAction("editor.setFields", { fields: { seriesName: "", seriesPart: "", seriesLabel: "" } }), setMenu(null))}>
            Not in a series
          </button>
          {series.map((s) => {
            const part = (s.parts.find((p) => p.slug === fields.slug)?.part ?? s.parts.length + 1).toString();
            return (
              <button
                key={s.slug}
                type="button"
                role="menuitemradio"
                aria-checked={s.name === fields.seriesName}
                className={s.name === fields.seriesName ? "on" : ""}
                onClick={() => {
                  runAction("editor.setFields", { fields: { seriesName: s.name, seriesPart: part } });
                  setMenu(null);
                }}
              >
                {s.name}
                <kbd>{s.parts.length}</kbd>
              </button>
            );
          })}
        </Popover>
      )}

      <div className="k-fld">
        <label htmlFor={fieldId("summary")} className="ed-fldlab">
          Summary
          <button type="button" disabled={summaryBusy} onClick={writeSummary}>
            {summaryBusy ? "✦ writing…" : "✦ write it"}
          </button>
        </label>
        <textarea {...areaProps("text")} id={fieldId("summary")} className="k-inp" value={fields.summary} onChange={(event) => setField("summary", event.target.value)} />
        <span className={`k-help${fields.summary.length > SUMMARY_LIMIT ? " err" : ""}`}>
          {fields.summary.length} / {SUMMARY_LIMIT}
        </span>
      </div>

      <div className="k-fld">
        <span className="k-fld-l">Search preview</span>
        <div className="ed-serp">
          <div className="u">
            {new URL(SITE_URL).host} › {[...prefix.split("/").filter(Boolean), fields.slug || slugify(fields.title)].join(" › ")}
          </div>
          <div className="t">{fields.title || "Untitled"}</div>
          <div className="s">{fields.metaDescription || fields.summary || "No summary yet: search engines will pick a sentence from the page."}</div>
        </div>
      </div>

      </Fold>

      <Fold
        id="tags"
        title="Tags and cover"
        keywords="tags cover image picture alt text word goal glyph"
        hint={fields.coverImage && !fields.coverAlt.trim() ? <span className="warn">alt missing</span> : tagList.length ? `${tagList.length} tag${tagList.length === 1 ? "" : "s"}` : undefined}
      >
      <div className="k-fld">
        <label htmlFor={fieldId("tags")}>Tags</label>
        <TagInput id={fieldId("tags")} tags={tagList} known={knownTags} onChange={(next) => setField("tags", next.join(", "))} />
      </div>

      <div className="k-fld">
        <span className="k-fld-l">Cover</span>
        {fields.coverImage && (
          <CoverFocusPicker src={fields.coverImage} alt={fields.coverAlt} focus={fields.coverFocus} onChange={(next) => setField("coverFocus", next)} />
        )}
        <div className="chips">
          <button id={fieldId("cover")} type="button" className="k-btn xs" disabled={coverBusy} onClick={() => coverInput.current?.click()}>
            {coverBusy ? "Uploading…" : fields.coverImage ? "Replace" : "Upload"}
          </button>
          {fields.coverImage && fields.coverFocus && (
            <button type="button" className="k-btn xs ghost" onClick={() => setField("coverFocus", null)}>
              Centre the crop
            </button>
          )}
          {fields.coverImage && (
            <button type="button" className="k-btn xs ghost" onClick={() => { setField("coverImage", null); setField("coverFocus", null); }}>
              Remove
            </button>
          )}
        </div>
        <input
          ref={coverInput}
          type="file"
          accept={IMAGE_ACCEPT}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void uploadCover(file);
            event.target.value = "";
          }}
        />
        <span className="k-help">{IMAGE_LIMITS_HINT}</span>
        {fields.coverImage && <input {...fieldProps("text")} id={fieldId("coverAlt")} className="k-inp" placeholder="Alt text" aria-label="Cover alt text" value={fields.coverAlt} onChange={(event) => setField("coverAlt", event.target.value)} />}
      </div>

      <div className="k-fld">
        <label htmlFor="ed-f-goal">Word goal</label>
        <input {...fieldProps("number")} id="ed-f-goal" className="k-inp mono" placeholder="e.g. 1500" value={fields.wordGoal} onChange={(event) => setField("wordGoal", event.target.value.replace(/\D/g, ""))} />
        <span className="k-help">The status bar shows how far the draft is. Leave empty for no goal.</span>
      </div>

      {fields.kind === "post" && (
        <>
          <div className="k-fld">
            <label htmlFor="ed-f-readfirst">Read first</label>
            <input {...fieldProps("code")} id="ed-f-readfirst" className="k-inp mono" placeholder="post-slug, wiki-page-slug" value={fields.readFirst} onChange={(event) => setField("readFirst", event.target.value)} />
            <span className="k-help">Up to four posts or wiki pages this one builds on, shown as chips at the top. Only published ones appear.</span>
          </div>
          <div className="k-fld">
            <label htmlFor="ed-f-level">Level</label>
            <Select
              id="ed-f-level"
              ariaLabel="Level"
              value={fields.level}
              onChange={(level) => setField("level", level)}
              options={[{ value: "", label: "Not set" }, ...POST_LEVELS.map((level) => ({ value: level, label: level[0].toUpperCase() + level.slice(1) }))]}
            />
          </div>
          <MaturityField session={session} />
          {fields.status === "draft" && (
            <div className="k-fld">
              <label htmlFor="ed-f-due">Due date</label>
              <DateTimeField dateOnly ariaLabel="Due date" value={fields.due} onChange={(due) => setField("due", due)} />
              <span className="k-help">Your own deadline, shown on the Calendar. Nothing is published on it.</span>
            </div>
          )}
        </>
      )}

      {fields.kind === "post" && (
        <div className="k-fld">
          <label htmlFor="ed-f-glyph">Code glyph</label>
          <textarea {...areaProps("code")} id="ed-f-glyph" className="k-inp mono" style={{ minHeight: 64 }} placeholder={"compare_exchange(head, A → B)\nABA: tag += 1"} value={fields.glyph} onChange={(event) => setField("glyph", event.target.value)} />
          <span className="k-help">A few short lines drawn on the post&apos;s cover; the first is its caption.</span>
        </div>
      )}

      </Fold>

      {fields.kind === "post" && (
        <Fold id="coverart" title="Cover animation" keywords="art motion" hint={fields.cover ? "chosen" : "topic's"}>
          <CoverSelector session={session} />
        </Fold>
      )}

      {fields.kind === "wiki" && (
        <Fold id="wiki" title="Wiki placement" keywords="book chapter parent" hint={fields.wikiBook || "new book"}>
        <div className="k-fld">
          <span className="k-fld-l">Book</span>
          <Select
            ariaLabel="Book"
            value={fields.wikiBook}
            onChange={(wikiBook) => void runAction("editor.setFields", { fields: { wikiBook, wikiParent: "" } })}
            options={[{ value: "", label: "This page starts a new book" }, ...books.map((book) => ({ value: book.slug, label: book.title }))]}
          />
          {fields.wikiBook && (
            <Select
              ariaLabel="Parent chapter"
              value={fields.wikiParent}
              onChange={(parent) => setField("wikiParent", parent)}
              options={[{ value: "", label: "Top level" }, ...chapters.map((chapter) => ({ value: chapter.slug, label: chapter.title }))]}
            />
          )}
          <span className="k-help">Order within the book is set on the Wiki page.</span>
        </div>
        </Fold>
      )}

      {fields.kind === "post" && (
        <Fold id="ctf" title="CTF write-up" keywords="event challenge capture the flag" hint={fields.ctfEvent || undefined} startsOpen={false}>
        <div className="k-fld">
          <span className="k-fld-l">Event</span>
          <input {...fieldProps("text")} className="k-inp" placeholder="Event, e.g. picoCTF 2026" aria-label="CTF event" value={fields.ctfEvent} onChange={(event) => setField("ctfEvent", event.target.value)} />
          {fields.ctfEvent && (
            <>
              <div style={{ display: "flex", gap: 6 }}>
                <Select
                  ariaLabel="CTF category"
                  creatable
                  placeholder="Category"
                  value={fields.ctfCategory}
                  onChange={(category) => setField("ctfCategory", category)}
                  options={CTF_CATEGORIES.map((category) => ({ value: category, label: category }))}
                />
                <NumberField ariaLabel="Points" placeholder="pts" width={80} value={fields.ctfPoints} onChange={(points) => setField("ctfPoints", points)} />
              </div>
              
              <div style={{ display: "flex", gap: 6 }}>
                <Select
                  ariaLabel="Difficulty"
                  placeholder="Difficulty"
                  value={fields.ctfDifficulty}
                  onChange={(difficulty) => setField("ctfDifficulty", difficulty)}
                  options={[{ value: "", label: "Difficulty" }, ...CTF_DIFFICULTIES.map((difficulty) => ({ value: difficulty, label: difficulty }))]}
                />
                <input {...fieldProps("text")} className="k-inp" placeholder="Platform" aria-label="Platform" value={fields.ctfPlatform} onChange={(event) => setField("ctfPlatform", event.target.value)} />
              </div>
            </>
          )}
        </div>
        </Fold>
      )}

      {fields.kind === "post" && <ReferencesFold session={session} />}

      <Fold id="seo" title="Search engines" keywords="meta description share title social image canonical noindex open graph" hint={fields.noindex ? "hidden" : undefined} startsOpen={false}>
      <div className="k-fld">
        <span className="k-fld-l">Meta description</span>
        <textarea {...areaProps("text")} className="k-inp" style={{ minHeight: 56 }} placeholder="Meta description: the summary when empty" aria-label="Meta description" value={fields.metaDescription} onChange={(event) => setField("metaDescription", event.target.value)} />
        {fields.metaDescription && <span className={`k-help${fields.metaDescription.length > 160 ? " err" : ""}`}>{fields.metaDescription.length} / 160</span>}
        <input {...fieldProps("text")} className="k-inp" placeholder="Share title: the post title when empty" aria-label="Share title" maxLength={CARD_TITLE_MAX} value={fields.ogTitle} onChange={(event) => setField("ogTitle", event.target.value)} />
        <input {...fieldProps("url")} className="k-inp" placeholder="Social image: the cover when empty" aria-label="Social image" value={fields.ogImage} onChange={(event) => setField("ogImage", event.target.value)} />
        <input {...fieldProps("url")} className="k-inp" placeholder="Canonical URL, for a cross-post" aria-label="Canonical URL" value={fields.canonical} onChange={(event) => setField("canonical", event.target.value)} />
        <Switch on={fields.noindex} label="Hide from search engines" onChange={(on) => setField("noindex", on)} />
      </div>
      </Fold>

      <Fold id="publish" title="Publish options" keywords="email subscribers feature home">
      <div className="k-fld">
        {fields.kind === "post" && <Switch on={fields.emailSubscribers} label="Email subscribers" onChange={(on) => setField("emailSubscribers", on)} />}
        <Switch on={fields.featured} label="Feature on home" onChange={(on) => setField("featured", on)} />
        {fields.featured && <a className="k-help" href="/admin/settings/featured" target="_blank" rel="noreferrer">Set its place on Home →</a>}
      </div>
      </Fold>
      <MoreLikeThis session={session} />
      </FoldFilter.Provider>
    </div>
  );
}
