"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState } from "../../../../components/admin/settings/controls";
import { TOPIC_CONTRAST_MIN, contrastRatio, suggestPassing, worstContrast, type Background } from "../../../../lib/contrast";
import { fetchSiteTheme } from "../../../../lib/siteTheme";
import { PALETTE_BY_KEY } from "../../../../lib/themePalettes";
import { SITE_THEME_FALLBACK, THEME_FAMILIES, type SiteTheme } from "../../../../lib/theme";
import {
  TOPIC_COVERS,
  TOPIC_TONES,
  deriveTopic,
  fetchTopics,
  saveTopics,
  topicInk,
  type Topic,
  type TopicCover,
  type TopicTone,
} from "../../../../lib/topic";
import { getPosts, type PostItem } from "../../../../lib/api";

/** How many posts a topic's "Start here" path holds (`domain::Topic`). */
const START_HERE_MAX = 3;

const KEY_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;

/** Every variant, dark and light, of the themes readers can pick: where a topic colour can land. */
function backgroundsFor(site: SiteTheme): Background[] {
  return THEME_FAMILIES.filter((family) => site.reader_families.includes(family.key)).flatMap((family) =>
    [family.dark, family.light].flatMap((variant) => {
      const palette = variant ? PALETTE_BY_KEY[variant] : undefined;
      return palette ? [{ name: palette.name, bg: palette.bg }] : [];
    }),
  );
}

function newTopic(key: string): Topic {
  return {
    key,
    label: key.charAt(0).toUpperCase() + key.slice(1),
    tone: "fnc",
    color: null,
    description: "",
    cover: "sys",
    start_here: [],
  };
}

/** The active theme's value of a slot, which is what a topic on that slot is drawn in right now. */
function slotHex(tone: TopicTone): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${tone}`).trim();
}

function pageBackgroundHex(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
}

/** Settings → Topics (docs/redesign `Settings`, the Topic colours panel), editing the topic record. */
export default function TopicSettingsPage() {
  const [site, setSite] = useState<SiteTheme>(SITE_THEME_FALLBACK);
  const [saved, setSaved] = useState<Topic[]>([]);
  const [draft, setDraft] = useState<Topic[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([fetchSiteTheme(), fetchTopics(), getPosts()]).then(([theme, topics, published]) => {
      setSite(theme);
      setSaved(topics);
      setDraft(topics);
      setPosts(published);
    });
  }, []);

  const backgrounds = useMemo(() => backgroundsFor(site), [site]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  function change(key: string, patch: Partial<Topic>) {
    setDraft((prev) => prev.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  }

  function remove(key: string) {
    setDraft((prev) => prev.filter((t) => t.key !== key));
    if (open === key) setOpen(null);
  }

  function addTopic() {
    const key = newKey.trim().toLowerCase();
    if (!KEY_PATTERN.test(key)) return setAddError("Lowercase letters, numbers and hyphens, starting with a letter.");
    if (draft.some((t) => t.key === key)) return setAddError(`"${key}" is already a topic.`);
    setAddError(null);
    setDraft((prev) => [...prev, newTopic(key)]);
    setOpen(key);
    setNewKey("");
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveTopics(draft);
      setSaved(draft);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsFrame section="topics">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Topic colours</span>
          {dirty || saving || error ? (
            <SaveState dirty={dirty} saving={saving} error={error} onSave={() => void save()} />
          ) : (
            <span style={{ letterSpacing: 0, textTransform: "none", fontWeight: 500 }}>checked against every theme</span>
          )}
        </h5>
        <div>
          {draft.map((topic) => {
            const custom = topic.color;
            const shown = custom ?? slotHex(topic.tone);
            const worst = custom
              ? worstContrast(custom, backgrounds)
              : { ratio: contrastRatio(shown, pageBackgroundHex()), against: "this theme" };
            const passes = worst.ratio >= TOPIC_CONTRAST_MIN;
            const suggestion = passes || !custom ? null : suggestPassing(custom, backgrounds);
            const isOpen = open === topic.key;
            return (
              <div key={topic.key} className="set-topic">
                <div className="set-colour" style={{ "--c": topicInk(topic) } as CSSProperties}>
                  <i aria-hidden />
                  <button
                    type="button"
                    className="name"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : topic.key)}
                  >
                    {topic.label}
                    {!passes && ` · on ${worst.against}`}
                  </button>
                  <span className="cap">{shown}</span>
                  {passes ? (
                    <span className="k-pill c k-st-pub">AA {worst.ratio.toFixed(1)}</span>
                  ) : suggestion ? (
                    <button
                      type="button"
                      className="k-pill c k-st-draft"
                      title={`Use ${suggestion}: the nearest shade that reads on every theme`}
                      onClick={() => change(topic.key, { color: suggestion })}
                    >
                      fails {worst.ratio.toFixed(1)} · use {suggestion}
                    </button>
                  ) : (
                    <span className="k-pill c k-st-draft">fails {worst.ratio.toFixed(1)}</span>
                  )}
                  <button type="button" className="x" aria-label={`Remove ${topic.label}`} onClick={() => remove(topic.key)}>
                    ✕
                  </button>
                </div>
                {isOpen && (
                  <TopicDetails
                    topic={topic}
                    posts={posts.filter((post) => deriveTopic(post.metadata) === topic.key)}
                    onChange={(patch) => change(topic.key, patch)}
                  />
                )}
              </div>
            );
          })}
        </div>
        <div className="k-fld">
          <label htmlFor="topic-new">Add a topic</label>
          <div className="set-add">
            <input
              id="topic-new"
              className={`k-inp mono${addError ? " err" : ""}`}
              placeholder="web-security"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTopic()}
            />
            <button type="button" className="k-btn xs" onClick={addTopic}>
              Add
            </button>
          </div>
          <span className={`k-help${addError ? " err" : ""}`}>
            {addError ??
              `A topic takes a theme colour, so it follows every theme. A custom colour must reach ${TOPIC_CONTRAST_MIN}:1 on every theme readers can pick. Removing a topic keeps its posts; they draw in the neutral colour.`}
          </span>
        </div>
      </section>
    </SettingsFrame>
  );
}

/** The rest of a topic's record: the name readers see, what it covers, its cards' cover and where to start. */
function TopicDetails({
  topic,
  posts,
  onChange,
}: {
  topic: Topic;
  posts: PostItem[];
  onChange: (patch: Partial<Topic>) => void;
}) {
  const id = `topic-${topic.key}`;
  return (
    <div className="set-topic-details">
      <div className="k-fld">
        <label htmlFor={`${id}-label`}>Label</label>
        <input
          id={`${id}-label`}
          className="k-inp"
          value={topic.label}
          maxLength={40}
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <span className="k-help">
          Posts use the key <code>{topic.key}</code>.
        </span>
      </div>
      <TopicColourField topic={topic} onChange={onChange} />
      <div className="k-fld">
        <label htmlFor={`${id}-cover`}>Cover</label>
        <select
          id={`${id}-cover`}
          className="k-select"
          value={topic.cover}
          onChange={(e) => onChange({ cover: e.target.value as TopicCover })}
        >
          {TOPIC_COVERS.map((cover) => (
            <option key={cover} value={cover}>
              {cover}
            </option>
          ))}
        </select>
      </div>
      <div className="k-fld wide">
        <label htmlFor={`${id}-description`}>Description</label>
        <textarea
          id={`${id}-description`}
          className="k-inp set-area"
          rows={2}
          value={topic.description}
          maxLength={280}
          placeholder="What this topic covers"
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>
      <StartHere picked={topic.start_here} posts={posts} onChange={(start_here) => onChange({ start_here })} />
    </div>
  );
}

/** A topic's colour: one of the theme's slots, or a custom hex for the rare topic that needs its own. */
function TopicColourField({ topic, onChange }: { topic: Topic; onChange: (patch: Partial<Topic>) => void }) {
  const id = `topic-${topic.key}`;
  return (
    <div className="k-fld wide">
      <span className="set-lab">Colour</span>
      <div className="set-tones" role="radiogroup" aria-label={`${topic.label} colour`}>
        {TOPIC_TONES.map((tone) => (
          <button
            key={tone}
            type="button"
            role="radio"
            aria-checked={topic.color === null && topic.tone === tone}
            aria-label={tone}
            className={topic.color === null && topic.tone === tone ? "on" : ""}
            style={{ "--c": `var(--${tone})` } as CSSProperties}
            onClick={() => onChange({ tone, color: null })}
          />
        ))}
        <label className="set-custom">
          <input
            id={`${id}-custom`}
            type="checkbox"
            checked={topic.color !== null}
            onChange={(e) => onChange({ color: e.target.checked ? slotHex(topic.tone) : null })}
          />
          Custom
        </label>
        {topic.color !== null && (
          <input
            type="color"
            value={topic.color}
            aria-label={`${topic.label} custom colour`}
            onChange={(e) => onChange({ color: e.target.value })}
          />
        )}
      </div>
    </div>
  );
}

/** The topic page's "Start here": up to three of the topic's posts, in reading order. */
function StartHere({
  picked,
  posts,
  onChange,
}: {
  picked: string[];
  posts: PostItem[];
  onChange: (next: string[]) => void;
}) {
  const titleOf = (slug: string) => posts.find((post) => post.slug === slug)?.title;
  const choices = posts.filter((post) => !picked.includes(post.slug));
  const move = (from: number, to: number) => {
    const next = [...picked];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  };
  return (
    <div className="k-fld wide">
      <span className="set-lab">Start here</span>
      {picked.length > 0 && (
        <ol className="set-start">
          {picked.map((slug, i) => (
            <li key={slug}>
              <span className="n">{i + 1}</span>
              <span className={titleOf(slug) ? undefined : "gone"}>{titleOf(slug) ?? `${slug} (not published)`}</span>
              <button type="button" className="x" aria-label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}>
                ↑
              </button>
              <button
                type="button"
                className="x"
                aria-label="Move down"
                disabled={i === picked.length - 1}
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
              <button type="button" className="x" aria-label="Remove" onClick={() => onChange(picked.filter((s) => s !== slug))}>
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}
      {picked.length < START_HERE_MAX && (
        <select
          className="k-select"
          aria-label="Add a post to Start here"
          value=""
          disabled={choices.length === 0}
          onChange={(e) => e.target.value && onChange([...picked, e.target.value])}
        >
          <option value="">{choices.length === 0 ? "No other published posts in this topic" : "Add a post…"}</option>
          {choices.map((post) => (
            <option key={post.slug} value={post.slug}>
              {post.title}
            </option>
          ))}
        </select>
      )}
      <span className="k-help">Up to {START_HERE_MAX} posts, in the order a newcomer should read them.</span>
    </div>
  );
}
