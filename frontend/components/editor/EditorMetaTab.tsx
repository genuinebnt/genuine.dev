"use client";

import { publicDocPath } from "../../lib/cmsPages";
import { DOC_STATUSES, parseDocStatus, type DocStatus } from "../../lib/lifecycle";
import { topicColor } from "../../lib/topic";
import { CTF_DIFFICULTIES } from "../../lib/metadata";
import UiCheckbox from "../ui/UiCheckbox";
import ScheduleDateTimeInput from "../ui/ScheduleDateTimeInput";

/** Common CTF categories offered as autocomplete; the field stays free-text. */
const CTF_CATEGORY_SUGGESTIONS = [
  "pwn", "web", "crypto", "reversing", "forensics", "misc", "osint", "hardware",
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type MetaTabProps = {
  title: string;
  slug: string;
  setSlug: (v: string) => void;
  summary: string;
  setSummary: (v: string) => void;
  kind: string;
  setKind: (v: string) => void;
  status: DocStatus;
  setStatus: (v: DocStatus) => void;
  scheduleAt: string;
  setScheduleAt: (v: string) => void;
  featured: boolean;
  setFeatured: (v: boolean) => void;
  tags: string;
  setTags: (v: string) => void;
  topic: string;
  setTopic: (v: string) => void;
  glyph: string;
  setGlyph: (v: string) => void;
  seriesName: string;
  setSeriesName: (v: string) => void;
  seriesPart: string;
  setSeriesPart: (v: string) => void;
  seriesLabel: string;
  setSeriesLabel: (v: string) => void;
  wikiBook: string;
  setWikiBook: (v: string) => void;
  wikiParent: string;
  setWikiParent: (v: string) => void;
  knownWikiBooks: { slug: string; title: string }[];
  knownWikiChapters: { slug: string; title: string }[];
  ctfEvent: string;
  setCtfEvent: (v: string) => void;
  ctfCategory: string;
  setCtfCategory: (v: string) => void;
  ctfDifficulty: string;
  setCtfDifficulty: (v: string) => void;
  ctfPlatform: string;
  setCtfPlatform: (v: string) => void;
  ctfPoints: string;
  setCtfPoints: (v: string) => void;
  knownSeries: { name: string; maxPart: number }[];
  /** Keys from the topic record, offered first. */
  knownTopics: string[];
  knownTags: string[];
  coverImage: string | null;
  setCoverImage: (v: string | null) => void;
  coverAlt: string;
  setCoverAlt: (v: string) => void;
  onCover: (e: React.ChangeEvent<HTMLInputElement>) => void;
  metaDescription: string;
  setMetaDescription: (v: string) => void;
  ogImage: string;
  setOgImage: (v: string) => void;
  canonical: string;
  setCanonical: (v: string) => void;
  noindex: boolean;
  setNoindex: (v: boolean) => void;
  words: number;
  readMin: number;
};

export default function EditorMetaTab({
  title,
  slug,
  setSlug,
  summary,
  setSummary,
  kind,
  setKind,
  status,
  setStatus,
  scheduleAt,
  setScheduleAt,
  featured,
  setFeatured,
  tags,
  setTags,
  topic,
  setTopic,
  glyph,
  setGlyph,
  seriesName,
  setSeriesName,
  seriesPart,
  setSeriesPart,
  seriesLabel,
  setSeriesLabel,
  wikiBook,
  setWikiBook,
  wikiParent,
  setWikiParent,
  knownWikiBooks,
  knownWikiChapters,
  ctfEvent,
  setCtfEvent,
  ctfCategory,
  setCtfCategory,
  ctfDifficulty,
  setCtfDifficulty,
  ctfPlatform,
  setCtfPlatform,
  ctfPoints,
  setCtfPoints,
  knownSeries,
  knownTopics,
  knownTags,
  coverImage,
  setCoverImage,
  coverAlt,
  setCoverAlt,
  onCover,
  metaDescription,
  setMetaDescription,
  ogImage,
  setOgImage,
  canonical,
  setCanonical,
  noindex,
  setNoindex,
  words,
  readMin,
}: MetaTabProps) {

  const matchedSeries = knownSeries.find(
    (s) => s.name.trim().toLowerCase() === seriesName.trim().toLowerCase(),
  );
  const suggestedPart = String((matchedSeries?.maxPart ?? 0) + 1);

  const currentTags = new Set(
    tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
  );
  const addTag = (tag: string) => {
    const list = tags.split(",").map((t) => t.trim()).filter(Boolean);
    if (!list.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setTags([...list, tag].join(", "));
    }
  };
  const tagSuggestions = knownTags.filter((t) => !currentTags.has(t.toLowerCase()));

  return (
    <>
      <div className="sb-section">
        <div className="sb-h">metadata</div>
        <div className="meta-field">
          <div className="mf-label">
            slug
            {title.trim() && (
              <button
                type="button"
                className="mf-link"
                style={{ marginLeft: "6px", fontSize: "10px" }}
                onClick={() => setSlug(slugify(title))}
              >
                ↻ from title
              </button>
            )}
          </div>
          <input
            className="mf-input"
            placeholder="from title"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          {(() => {
            const live = publicDocPath({ slug: slug || "…", kind });
            return live ? <div className="slug-preview">Live URL: genuine.dev{live}</div> : null;
          })()}
        </div>
        <div className="meta-field">
          <div className="mf-label">summary</div>
          <textarea
            className="mf-input"
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: "6px" }}>
          <div className="meta-field" style={{ flex: 1 }}>
            <div className="mf-label">kind</div>
            <select className="mf-input" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="post">post</option>
              <option value="page">page</option>
              <option value="wiki">wiki</option>
            </select>
          </div>
          <div className="meta-field" style={{ flex: 1 }}>
            <div className="mf-label">status</div>
            <select className="mf-input" value={status} onChange={(e) => setStatus(parseDocStatus(e.target.value))}>
              {DOC_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        </div>
        {status === "scheduled" && (
          <div className="meta-field">
            <div className="mf-label">publish at</div>
            <ScheduleDateTimeInput value={scheduleAt} onChange={setScheduleAt} />
          </div>
        )}
      </div>

      <div className="sb-section">
        <div className="sb-h">topic</div>
        <div className="topic-input-row">
          <span
            className="topic-swatch"
            style={{ background: topic ? topicColor(topic) : "var(--line)" }}
            aria-hidden
          />
          <input
            className="mf-input"
            placeholder="pick or type a new topic…"
            value={topic}
            list="known-topics"
            onChange={(e) => setTopic(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
          />
          <datalist id="known-topics">
            {knownTopics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div className="topic-grid">
          {knownTopics.map((t) => (
            <button
              key={t}
              type="button"
              className={`tpick${topic === t ? " sel" : ""}`}
              style={
                topic === t
                  ? {
                      borderColor: topicColor(t),
                      color: topicColor(t),
                      background: `color-mix(in srgb, ${topicColor(t)} 9%, transparent)`,
                    }
                  : undefined
              }
              onClick={() => setTopic(topic === t ? "" : t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="slug-preview">
          New topics get an auto accent and appear as a filter on /writing automatically.
        </div>
      </div>

      {kind === "post" && (
        <div className="sb-section">
          <div className="sb-h">code glyph</div>
          <textarea
            className="mf-input mf-glyph"
            rows={3}
            placeholder={"compare_exchange(head, A → B)\nABA: tag += 1"}
            value={glyph}
            onChange={(e) => setGlyph(e.target.value)}
          />
          <div className="slug-preview">A few short lines of code drawn on the post&apos;s cover; the first is its caption.</div>
        </div>
      )}

      <div className="sb-section">
        <div className="sb-h">tags</div>
        <input
          className="mf-input"
          placeholder="rust, performance, …"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
        />
        {tagSuggestions.length > 0 && (
          <div className="tag-suggest">
            {tagSuggestions.slice(0, 14).map((t) => (
              <button key={t} type="button" className="tag-suggest-chip" onClick={() => addTag(t)}>
                + {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {kind === "post" && (
      <div className="sb-section">
        <div className="sb-h">series</div>
        <div style={{ display: "flex", gap: "6px" }}>
          <input
            className="mf-input"
            placeholder="Series name"
            value={seriesName}
            list="known-series"
            onChange={(e) => setSeriesName(e.target.value)}
            style={{ flex: 1 }}
          />
          <datalist id="known-series">
            {knownSeries.map((s) => (
              <option key={s.name} value={s.name} />
            ))}
          </datalist>
          <input
            className="mf-input"
            type="number"
            min={1}
            value={seriesPart}
            onChange={(e) => setSeriesPart(e.target.value)}
            style={{ width: "52px" }}
          />
        </div>
        {seriesName.trim() && (
          <input
            className="mf-input"
            placeholder="Part label, e.g. reclaim"
            aria-label="Part label"
            value={seriesLabel}
            onChange={(e) => setSeriesLabel(e.target.value)}
            style={{ marginTop: "6px" }}
          />
        )}
        {seriesName.trim() && (
          <div className="slug-preview">
            {matchedSeries
              ? `“${matchedSeries.name}” · ${matchedSeries.maxPart} part${matchedSeries.maxPart === 1 ? "" : "s"} so far`
              : "New series"}
            {seriesPart !== suggestedPart && (
              <>
                {" · "}
                <button type="button" className="mf-link" onClick={() => setSeriesPart(suggestedPart)}>
                  use part {suggestedPart}
                </button>
              </>
            )}
          </div>
        )}
      </div>
      )}

      {kind === "wiki" && (
      <div className="sb-section">
        <div className="sb-h">wiki placement</div>
        <div className="mf-label">book</div>
        <input
          className="mf-input"
          placeholder="Existing book, or leave empty to make this the book root"
          value={wikiBook}
          list="known-wiki-books"
          onChange={(e) => {
            // A parent chapter only makes sense within the book it was picked
            // from — carrying it over silently when the book changes would
            // save a "parent" that's really in some other, now-abandoned book.
            setWikiBook(e.target.value);
            setWikiParent("");
          }}
        />
        <datalist id="known-wiki-books">
          {knownWikiBooks.map((b) => (
            <option key={b.slug} value={b.slug}>{b.title}</option>
          ))}
        </datalist>
        {wikiBook.trim() && (
          <>
            <div className="mf-label" style={{ marginTop: "8px" }}>parent chapter</div>
            <select
              className="mf-input"
              value={wikiParent}
              onChange={(e) => setWikiParent(e.target.value)}
            >
              <option value="">— top level —</option>
              {knownWikiChapters.map((c) => (
                <option key={c.slug} value={c.slug}>{c.title}</option>
              ))}
            </select>
          </>
        )}
        <div className="slug-preview">
          {wikiBook.trim()
            ? "Order within the book is set on the Wiki admin page after saving."
            : "Empty book field makes this document the root of a new book (its own slug becomes the book id)."}
        </div>
      </div>
      )}

      {kind === "post" && (
      <div className="sb-section">
        <div className="sb-h">ctf write-up</div>
        <input
          className="mf-input"
          placeholder="Event (e.g. picoCTF 2026)"
          value={ctfEvent}
          onChange={(e) => setCtfEvent(e.target.value)}
        />
        <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
          <input
            className="mf-input"
            placeholder="Category"
            value={ctfCategory}
            list="ctf-categories"
            onChange={(e) => setCtfCategory(e.target.value)}
            style={{ flex: 1 }}
          />
          <datalist id="ctf-categories">
            {CTF_CATEGORY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <input
            className="mf-input"
            type="number"
            min={0}
            placeholder="pts"
            value={ctfPoints}
            onChange={(e) => setCtfPoints(e.target.value)}
            style={{ width: "68px" }}
          />
        </div>
        <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
          <select
            className="mf-input"
            value={ctfDifficulty}
            onChange={(e) => setCtfDifficulty(e.target.value)}
            style={{ flex: 1 }}
          >
            <option value="">difficulty…</option>
            {CTF_DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            className="mf-input"
            placeholder="Platform"
            value={ctfPlatform}
            onChange={(e) => setCtfPlatform(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>
        <div className="slug-preview">
          {ctfEvent.trim() && ctfCategory.trim()
            ? "Renders a challenge card above the write-up."
            : "Event + category required to mark this a write-up."}
        </div>
      </div>
      )}

      <div className="sb-section">
        <div className="sb-h">options</div>
        <UiCheckbox checked={featured} onChange={setFeatured} label="Featured on homepage" />
      </div>

      <div className="sb-section">
        <div className="sb-h">cover image</div>
        {coverImage && (
          // next/image needs known dimensions and an allowlisted domain; this previews
          // arbitrary uploaded/user-supplied URLs, so a plain <img> is the right fit.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverImage}
            alt="cover"
            style={{ width: "100%", borderRadius: "var(--radius)", marginBottom: "6px" }}
          />
        )}
        <div style={{ display: "flex", gap: "6px" }}>
          <label className="btn-sm" style={{ cursor: "pointer" }}>
            {coverImage ? "Replace" : "Upload"}
            <input type="file" accept="image/*" hidden onChange={onCover} />
          </label>
          {coverImage && (
            <button type="button" className="btn-sm danger" onClick={() => setCoverImage(null)}>
              Remove
            </button>
          )}
        </div>
        {coverImage && (
          <input
            className="mf-input"
            style={{ marginTop: "6px" }}
            placeholder="Alt text (accessibility + SEO)"
            value={coverAlt}
            onChange={(e) => setCoverAlt(e.target.value)}
          />
        )}
      </div>

      <div className="sb-section">
        <div className="sb-h">seo</div>
        <div className="meta-field">
          <div className="mf-label">meta description</div>
          <textarea
            className="mf-input"
            rows={2}
            placeholder="Falls back to the summary"
            value={metaDescription}
            onChange={(e) => setMetaDescription(e.target.value)}
          />
        </div>
        <div className="meta-field">
          <div className="mf-label">social image (OG)</div>
          <input
            className="mf-input"
            placeholder="Falls back to the cover image"
            value={ogImage}
            onChange={(e) => setOgImage(e.target.value)}
          />
        </div>
        <div className="meta-field">
          <div className="mf-label">canonical URL</div>
          <input
            className="mf-input"
            placeholder="Only for cross-posts"
            value={canonical}
            onChange={(e) => setCanonical(e.target.value)}
          />
        </div>
        <UiCheckbox checked={noindex} onChange={setNoindex} label="Hide from search engines (noindex)" />
      </div>

      <div className="sb-section">
        <div className="sb-h">stats</div>
        <div className="stat-row">
          <div className="stat-box">
            <div className="sv">{words}</div>
            <div className="sl">words</div>
          </div>
          <div className="stat-box">
            <div className="sv">{readMin}</div>
            <div className="sl">min read</div>
          </div>
        </div>
      </div>
    </>
  );
}
