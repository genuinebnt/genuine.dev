"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState } from "../../../../components/admin/settings/controls";
import { TOPIC_CONTRAST_MIN, suggestPassing, worstContrast, type Background } from "../../../../lib/contrast";
import { fetchSiteTheme } from "../../../../lib/siteTheme";
import { PALETTE_BY_KEY } from "../../../../lib/themePalettes";
import { SITE_THEME_FALLBACK, THEME_FAMILIES, type SiteTheme } from "../../../../lib/theme";
import { TOPIC_COVERS, fetchTopics, saveTopics, type Topic, type TopicCover } from "../../../../lib/topic";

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

function newTopic(key: string, color: string): Topic {
  return { key, label: key.charAt(0).toUpperCase() + key.slice(1), color, description: "", cover: "sys" };
}

/** Settings → Topics (docs/redesign `Settings`, the Topic colours panel), editing the topic record. */
export default function TopicSettingsPage() {
  const [site, setSite] = useState<SiteTheme>(SITE_THEME_FALLBACK);
  const [saved, setSaved] = useState<Topic[]>([]);
  const [draft, setDraft] = useState<Topic[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newColor, setNewColor] = useState("#4a90e8");
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([fetchSiteTheme(), fetchTopics()]).then(([theme, topics]) => {
      setSite(theme);
      setSaved(topics);
      setDraft(topics);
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
    setDraft((prev) => [...prev, newTopic(key, newColor)]);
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
            const worst = worstContrast(topic.color, backgrounds);
            const passes = worst.ratio >= TOPIC_CONTRAST_MIN;
            const suggestion = passes ? null : suggestPassing(topic.color, backgrounds);
            const isOpen = open === topic.key;
            return (
              <div key={topic.key} className="set-topic">
                <div className="set-colour" style={{ "--c": topic.color } as CSSProperties}>
                  <label title={`Change the ${topic.label} colour`}>
                    <input
                      type="color"
                      value={topic.color}
                      aria-label={`${topic.label} colour`}
                      onChange={(e) => change(topic.key, { color: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className="name"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : topic.key)}
                  >
                    {topic.label}
                    {!passes && ` · on ${worst.against}`}
                  </button>
                  <span className="cap">{topic.color}</span>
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
                {isOpen && <TopicDetails topic={topic} onChange={(patch) => change(topic.key, patch)} />}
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
            <input type="color" value={newColor} aria-label="New topic colour" onChange={(e) => setNewColor(e.target.value)} />
            <button type="button" className="k-btn xs" onClick={addTopic}>
              Add
            </button>
          </div>
          <span className={`k-help${addError ? " err" : ""}`}>
            {addError ??
              `A colour must reach ${TOPIC_CONTRAST_MIN}:1 on every theme readers can pick, dark and light. Removing a topic keeps its posts; they fall back to a derived colour.`}
          </span>
        </div>
      </section>
    </SettingsFrame>
  );
}

/** The rest of a topic's record: the name readers see, what it covers, and its cards' cover. */
function TopicDetails({ topic, onChange }: { topic: Topic; onChange: (patch: Partial<Topic>) => void }) {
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
    </div>
  );
}
