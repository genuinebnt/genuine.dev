"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState } from "../../../../components/admin/settings/controls";
import { TOPIC_CONTRAST_MIN, suggestPassing, worstContrast, type Background } from "../../../../lib/contrast";
import { fetchSiteTheme, fetchTopicColors, saveTopicColors, type TopicColor } from "../../../../lib/siteTheme";
import { PALETTE_BY_KEY } from "../../../../lib/themePalettes";
import { SITE_THEME_FALLBACK, THEME_FAMILIES, type SiteTheme } from "../../../../lib/theme";
import { TOPIC_COLORS, TOPIC_KEYS } from "../../../../lib/topic";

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

/** Settings → Topics (docs/redesign `Settings`, the Topic colours panel). */
export default function TopicSettingsPage() {
  const [site, setSite] = useState<SiteTheme>(SITE_THEME_FALLBACK);
  const [saved, setSaved] = useState<TopicColor[]>([]);
  const [draft, setDraft] = useState<TopicColor[]>([]);
  const [newKey, setNewKey] = useState("");
  const [newColor, setNewColor] = useState("#4a90e8");
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([fetchSiteTheme(), fetchTopicColors()]).then(([theme, colors]) => {
      setSite(theme);
      setSaved(colors);
      setDraft(colors);
    });
  }, []);

  const backgrounds = useMemo(() => backgroundsFor(site), [site]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const overrideFor = (key: string) => draft.find((t) => t.key === key)?.color;
  const isCurated = (key: string) => (TOPIC_KEYS as string[]).includes(key);
  const rows = [
    ...TOPIC_KEYS.map((key) => ({ key, color: overrideFor(key) ?? TOPIC_COLORS[key], overridden: Boolean(overrideFor(key)) })),
    ...draft.filter((t) => !isCurated(t.key)).map((t) => ({ ...t, overridden: false })),
  ];

  function setColor(key: string, color: string) {
    setDraft((prev) => [...prev.filter((t) => t.key !== key), { key, color }]);
  }

  function forget(key: string) {
    setDraft((prev) => prev.filter((t) => t.key !== key));
  }

  function addTopic() {
    const key = newKey.trim().toLowerCase();
    if (!KEY_PATTERN.test(key)) return setAddError("Lowercase letters, numbers and hyphens, starting with a letter.");
    if (isCurated(key) || draft.some((t) => t.key === key)) return setAddError(`"${key}" already has a colour.`);
    setAddError(null);
    setColor(key, newColor);
    setNewKey("");
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveTopicColors(draft);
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
          {rows.map(({ key, color, overridden }) => {
            const worst = worstContrast(color, backgrounds);
            const passes = worst.ratio >= TOPIC_CONTRAST_MIN;
            const suggestion = passes ? null : suggestPassing(color, backgrounds);
            return (
              <div key={key} className="set-colour" style={{ "--c": color } as CSSProperties}>
                <label title={`Change the ${key} colour`}>
                  <input type="color" value={color} aria-label={`${key} colour`} onChange={(e) => setColor(key, e.target.value)} />
                </label>
                <span>
                  {key}
                  {!passes && ` · on ${worst.against}`}
                </span>
                <span className="cap">{color}</span>
                {passes ? (
                  <span className="k-pill c k-st-pub">AA {worst.ratio.toFixed(1)}</span>
                ) : suggestion ? (
                  <button
                    type="button"
                    className="k-pill c k-st-draft"
                    title={`Use ${suggestion}: the nearest shade that reads on every theme`}
                    onClick={() => setColor(key, suggestion)}
                  >
                    fails {worst.ratio.toFixed(1)} · use {suggestion}
                  </button>
                ) : (
                  <span className="k-pill c k-st-draft">fails {worst.ratio.toFixed(1)}</span>
                )}
                {isCurated(key) ? (
                  overridden ? (
                    <button type="button" className="x" aria-label={`Reset ${key} to its default`} onClick={() => forget(key)}>
                      reset
                    </button>
                  ) : (
                    <span />
                  )
                ) : (
                  <button type="button" className="x" aria-label={`Remove ${key}`} onClick={() => forget(key)}>
                    ✕
                  </button>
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
            <input type="color" value={newColor} aria-label="New topic colour" onChange={(e) => setNewColor(e.target.value)} />
            <button type="button" className="k-btn xs" onClick={addTopic}>
              Add
            </button>
          </div>
          <span className={`k-help${addError ? " err" : ""}`}>
            {addError ?? `A colour must reach ${TOPIC_CONTRAST_MIN}:1 on every theme readers can pick, dark and light.`}
          </span>
        </div>
      </section>
    </SettingsFrame>
  );
}
