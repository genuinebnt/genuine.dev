"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { Checkbox } from "@/components/ui/Checkbox";
import { ColorField } from "@/components/ui/ColorField";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import SettingField from "../../../../components/admin/settings/SettingField";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingsList, { type ListSort } from "../../../../components/admin/settings/SettingsList";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import IconButton from "../../../../components/ui/IconButton";
import { countListChanges, rebaseList } from "../../../../lib/admin/settingsDraft";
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
import { Select } from "@/components/ui/Select";
import BulkEditWithAi from "../../../../components/admin/editAi/BulkEditWithAi";
import EditWithAi from "../../../../components/admin/editAi/EditWithAi";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { useAdopt } from "../../../../hooks/useAdopt";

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

const TOPIC_SORTS: ListSort<Topic>[] = [
  { id: "order", label: "Site order", compare: () => 0 },
  { id: "name", label: "A to Z", compare: (a, b) => a.label.localeCompare(b.label) },
];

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
  const [picked, setPicked] = useState<string[]>([]);
  const [aiOpen, setAiOpen] = useState(false);

  useEffect(() => {
    void Promise.all([fetchSiteTheme(), fetchTopics(), getPosts()]).then(([theme, topics, published]) => {
      setSite(theme);
      setSaved(topics);
      setDraft(topics);
      setPosts(published);
    });
  }, []);
  const adopt = useAdopt(saved, setSaved, setDraft, (was, typed, now) => rebaseList(was, typed, now, (topic) => topic.key));
  useSiteChanges(["settings", "documents"], () =>
    Promise.all([fetchTopics(), getPosts()]).then(([topics, published]) => {
      adopt(topics);
      setPosts(published);
    }),
  );

  const backgrounds = useMemo(() => backgroundsFor(site), [site]);
  useSettingsDraft({
    changes: countListChanges(saved, draft, (topic) => topic.key),
    saving,
    error,
    onSave: () => save(),
    onDiscard: () => setDraft(saved),
  });

  function change(key: string, patch: Partial<Topic>) {
    setDraft((prev) => prev.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  }

  /** What was accepted goes into the draft like a typed edit; the Save bar keeps it. */
  async function acceptIntoDraft(saves: { id: string; changes: Record<string, string> }[]) {
    for (const { id, changes } of saves) change(id, { ...(changes.label !== undefined && { label: changes.label }), ...(changes.description !== undefined && { description: changes.description }) });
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
          <span style={{ letterSpacing: 0, textTransform: "none", fontWeight: 500 }}>checked against every theme</span>
        </h5>
        {aiOpen && picked.length > 0 && (
          <BulkEditWithAi
            kind="topic"
            toDraft
            items={draft.filter((topic) => picked.includes(topic.key)).map((topic) => ({ id: topic.key, label: topic.label, values: { label: topic.label, description: topic.description } }))}
            onSave={acceptIntoDraft}
            onClose={() => setAiOpen(false)}
          />
        )}
        <SettingsList
          items={draft}
          rowKey={(topic) => topic.key}
          haystack={(topic) => `${topic.label} ${topic.key} ${topic.description}`}
          noun="topics"
          sorts={TOPIC_SORTS}
          empty={{ title: "No topics yet", text: "A topic gives its posts a colour, a cover and a Start here path." }}
          actions={
            picked.length > 0 && (
              <button type="button" className="set-btn" aria-expanded={aiOpen} onClick={() => setAiOpen(!aiOpen)}>
                ✦ Edit {picked.length} with AI
              </button>
            )
          }
        >
          {(topic) => {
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
                  <Checkbox checked={picked.includes(topic.key)} onChange={(on) => setPicked((all) => (on ? [...all, topic.key] : all.filter((key) => key !== topic.key)))}>
                    <span className="set-vh">Select {topic.label}</span>
                  </Checkbox>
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
                      data-tip={`Use ${suggestion}: the nearest shade that reads on every theme`}
                      onClick={() => change(topic.key, { color: suggestion })}
                    >
                      fails {worst.ratio.toFixed(1)} · use {suggestion}
                    </button>
                  ) : (
                    <span className="k-pill c k-st-draft">fails {worst.ratio.toFixed(1)}</span>
                  )}
                  <IconButton size="sm" label={`Remove ${topic.label}`} onClick={() => remove(topic.key)}>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                      <path d="m4 4 8 8M12 4l-8 8" />
                    </svg>
                  </IconButton>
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
          }}
        </SettingsList>
        <SettingField
          id="topic-new"
          label="Add a topic"
          labelFor="topic-new-input"
          help={`A topic takes a theme colour, so it follows every theme. A custom colour must reach ${TOPIC_CONTRAST_MIN}:1 on every theme readers can pick. Removing a topic keeps its posts; they draw in the neutral colour.`}
          error={addError}
          wide
        >
          <input {...fieldProps("slug")}
            id="topic-new-input"
            className={`k-inp mono${addError ? " err" : ""}`}
            placeholder="web-security"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTopic()}
          />
          <button type="button" className="set-btn" onClick={addTopic}>
            Add
          </button>
        </SettingField>
      </section>
    </SettingsFrame>
  );
}

/** The rest of a topic's record: the name readers see, what it covers, the covers its posts lean towards and where to start. */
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
      <EditWithAi kind="topic" values={{ label: topic.label, description: topic.description }} onChange={({ label, description }) => onChange({ ...(label !== undefined && { label }), ...(description !== undefined && { description }) })} />
      <SettingField id={`${id}-label`} label="Label" labelFor={`${id}-label-input`} help={<>Posts use the key <code>{topic.key}</code>.</>} wide>
        <input {...fieldProps("text")} id={`${id}-label-input`} className="k-inp" value={topic.label} maxLength={40} onChange={(e) => onChange({ label: e.target.value })} />
      </SettingField>
      <TopicColourField topic={topic} onChange={onChange} />
      <SettingField id={`${id}-cover`} label="Cover family" labelFor={`${id}-cover-input`} help="Posts that choose no cover lean towards this family of animations.">
        <Select
          id={`${id}-cover-input`}
          value={topic.cover}
          onChange={(cover) => onChange({ cover: cover as TopicCover })}
          options={TOPIC_COVERS.map((cover) => ({ value: cover, label: cover }))}
        />
      </SettingField>
      <SettingField id={`${id}-description`} label="Description" labelFor={`${id}-description-input`} wide>
        <textarea {...areaProps("text")}
          id={`${id}-description-input`}
          className="k-inp set-area"
          rows={2}
          value={topic.description}
          maxLength={280}
          placeholder="What this topic covers"
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </SettingField>
      <StartHere topicKey={topic.key} picked={topic.start_here} posts={posts} onChange={(start_here) => onChange({ start_here })} />
    </div>
  );
}

/** A topic's colour: one of the theme's slots, or a custom hex for the rare topic that needs its own. */
function TopicColourField({ topic, onChange }: { topic: Topic; onChange: (patch: Partial<Topic>) => void }) {
  return (
    <SettingField id={`topic-${topic.key}-colour`} label="Colour" wide>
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
        <Checkbox checked={topic.color !== null} onChange={(custom) => onChange({ color: custom ? slotHex(topic.tone) : null })}>
          Custom
        </Checkbox>
        {topic.color !== null && (
          <ColorField
            value={topic.color}
            ariaLabel={`${topic.label} custom colour`}
            swatches={TOPIC_TONES.map(slotHex)}
            onChange={(color) => onChange({ color })}
          />
        )}
      </div>
    </SettingField>
  );
}

/** The topic page's "Start here": up to three of the topic's posts, in reading order. */
function StartHere({
  topicKey,
  picked,
  posts,
  onChange,
}: {
  topicKey: string;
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
    <SettingField id={`topic-${topicKey}-start`} label="Start here" help={`Up to ${START_HERE_MAX} posts, in the order a newcomer should read them.`} wide>
      <div className="set-start-body">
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
          <Select
            ariaLabel="Add a post to Start here"
            value=""
            placeholder={choices.length === 0 ? "No other published posts in this topic" : "Add a post…"}
            disabled={choices.length === 0}
            onChange={(slug) => onChange([...picked, slug])}
            options={choices.map((post) => ({ value: post.slug, label: post.title }))}
          />
        )}
      </div>
    </SettingField>
  );
}
