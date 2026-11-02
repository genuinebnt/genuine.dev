"use client";

import { useEffect, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState, Segmented, Switch } from "../../../../components/admin/settings/controls";
import { CODE_FONTS, DEFAULT_FONT_SETTINGS, UI_FONTS, applyFonts, type FontSettings } from "../../../../lib/fonts";
import { DEFAULT_SITE_LAYOUT, WIDTH_RANGES, applyLayout, type PostRails, type SiteLayout } from "../../../../lib/siteLayout";
import {
  fetchFontSettings,
  fetchSiteLayout,
  fetchSiteTheme,
  saveFontSettings,
  saveSiteLayout,
} from "../../../../lib/siteTheme";
import {
  ACCENT_PRESETS,
  SITE_THEME_FALLBACK,
  THEME_FAMILIES,
  isLightTheme,
  persistSiteTheme,
  type SiteTheme,
} from "../../../../lib/theme";
import { ThemePreview } from "../../../../components/appearance/ThemePreview";
import { Select } from "@/components/ui/Select";

const GREEN = { "--c": "var(--grn)" } as CSSProperties;

/** Settings → Appearance (docs/redesign `SettingsMore`: the Appearance and Layout panels). */
export default function AppearanceSettingsPage() {
  return (
    <SettingsFrame section="appearance">
      <AppearancePanel />
      <LayoutPanel />
    </SettingsFrame>
  );
}

type Look = { theme: SiteTheme; fonts: FontSettings };

function AppearancePanel() {
  const [saved, setSaved] = useState<Look>({ theme: SITE_THEME_FALLBACK, fonts: DEFAULT_FONT_SETTINGS });
  const [look, setLook] = useState<Look>(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([fetchSiteTheme(), fetchFontSettings()]).then(([theme, fonts]) => {
      setSaved({ theme, fonts });
      setLook({ theme, fonts });
    });
  }, []);

  const dirty = JSON.stringify(look) !== JSON.stringify(saved);
  const setTheme = (patch: Partial<SiteTheme>) => setLook((prev) => ({ ...prev, theme: { ...prev.theme, ...patch } }));
  const setFonts = (patch: Partial<FontSettings>) => setLook((prev) => ({ ...prev, fonts: { ...prev.fonts, ...patch } }));

  function toggleReaderFamily(key: string) {
    const picks = look.theme.reader_families;
    // The default stays pickable: readers must be able to return to where they started.
    if (key === look.theme.theme) return;
    const next = picks.includes(key) ? picks.filter((k) => k !== key) : [...picks, key];
    setTheme({ reader_families: THEME_FAMILIES.map((f) => f.key).filter((k) => next.includes(k)) });
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await Promise.all([persistSiteTheme(look.theme), saveFontSettings(look.fonts)]);
      applyFonts(look.fonts);
      setSaved(look);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  const defaults = THEME_FAMILIES.filter((f) => look.theme.reader_families.includes(f.key));

  return (
    <>
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Appearance</span>
        {(dirty || saving || error) && <SaveState dirty={dirty} saving={saving} error={error} onSave={() => void save()} />}
      </h5>
      <div className="k-fld">
        <span className="k-fld-l">Default theme</span>
        <Segmented
          label="Default theme"
          value={look.theme.theme}
          options={defaults.map((f) => ({ value: f.key, label: f.name }))}
          onChange={(theme) => setTheme({ theme })}
        />
      </div>
      <div className="k-fld">
        <span className="k-fld-l">Themes readers can pick</span>
        <div className="k-chips" role="group" aria-label="Themes readers can pick">
          {THEME_FAMILIES.map((family) => {
            const on = look.theme.reader_families.includes(family.key);
            return (
              <button
                key={family.key}
                type="button"
                className={`k-chip sm${on ? " on" : ""}`}
                style={on ? GREEN : undefined}
                aria-pressed={on}
                disabled={family.key === look.theme.theme}
                data-tip={family.key === look.theme.theme ? "The default theme is always offered" : undefined}
                onClick={() => toggleReaderFamily(family.key)}
              >
                {on && "✓ "}
                {family.name}
              </button>
            );
          })}
        </div>
      </div>
      <div className="k-g2" style={{ gap: 12 }}>
        <div className="k-fld">
          <label htmlFor="font-reading">Reading font</label>
          <Select id="font-reading" value={look.fonts.ui_font} onChange={(ui_font) => setFonts({ ui_font })} options={UI_FONTS.map((font) => ({ value: font.key, label: font.label }))} />
        </div>
        <div className="k-fld">
          <label htmlFor="font-code">Code font</label>
          <Select id="font-code" value={look.fonts.code_font} onChange={(code_font) => setFonts({ code_font })} options={CODE_FONTS.map((font) => ({ value: font.key, label: font.label }))} />
        </div>
      </div>
      <Switch on={look.fonts.ligatures_enabled} onChange={(on) => setFonts({ ligatures_enabled: on })}>
        Ligatures in prose and code
      </Switch>
      <Switch on={look.theme.accent_words} onChange={(on) => setTheme({ accent_words: on })}>
        Animated accent words
      </Switch>
    </section>
    <PreviewPanel family={look.theme.theme} />
    </>
  );
}

/** The default theme drawn as a post, so a choice is seen before it is saved. Mode and accent are try-outs only. */
function PreviewPanel({ family }: { family: string }) {
  const [mode, setMode] = useState<"dark" | "light">("dark");
  const [accent, setAccent] = useState("theme");

  useEffect(() => setMode(isLightTheme() ? "light" : "dark"), []);

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Preview</span>
      </h5>
      <div className="k-g2" style={{ gap: 12, alignItems: "end" }}>
        <div className="k-fld">
          <span className="k-fld-l">Mode</span>
          <Segmented
            label="Preview mode"
            value={mode}
            options={[
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ]}
            onChange={setMode}
          />
        </div>
        <div className="k-fld">
          <span className="k-fld-l">Accent</span>
          <div className="thp-acs" role="group" aria-label="Preview accent">
            <button
              type="button"
              className={accent === "theme" ? "on" : ""}
              style={{ "--sw": "conic-gradient(var(--acc), var(--vio), var(--grn), var(--acc))" } as CSSProperties}
              aria-label="Theme default"
              aria-pressed={accent === "theme"}
              onClick={() => setAccent("theme")}
            />
            {ACCENT_PRESETS.map((name) => (
              <button
                key={name}
                type="button"
                data-accent-swatch={name}
                className={accent === name ? "on" : ""}
                aria-label={name}
                aria-pressed={accent === name}
                onClick={() => setAccent(name)}
              />
            ))}
          </div>
        </div>
      </div>
      <ThemePreview family={family} light={mode === "light"} accent={accent} />
    </section>
  );
}

const WIDTHS: { key: "reading_column" | "index_pages" | "left_rail" | "right_rail"; label: string }[] = [
  { key: "reading_column", label: "Reading column" },
  { key: "index_pages", label: "Index pages" },
  { key: "left_rail", label: "Left rail" },
  { key: "right_rail", label: "Right rail" },
];

const STEP = 20;

function LayoutPanel() {
  const [saved, setSaved] = useState<SiteLayout>(DEFAULT_SITE_LAYOUT);
  const [layout, setLayout] = useState<SiteLayout>(DEFAULT_SITE_LAYOUT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchSiteLayout().then((value) => {
      setSaved(value);
      setLayout(value);
    });
  }, []);

  const dirty = JSON.stringify(layout) !== JSON.stringify(saved);

  async function save(next: SiteLayout) {
    setSaving(true);
    setError(null);
    try {
      await saveSiteLayout(next);
      applyLayout(next);
      setSaved(next);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Layout · page widths</span>
        {dirty || saving || error ? (
          <SaveState dirty={dirty} saving={saving} error={error} onSave={() => void save(layout)} />
        ) : (
          <button type="button" onClick={() => setLayout(DEFAULT_SITE_LAYOUT)}>
            reset
          </button>
        )}
      </h5>
      <div>
        {WIDTHS.map(({ key, label }) => {
          const range = WIDTH_RANGES[key];
          // Index pages can also run full width: that's one step past the widest cap.
          const full = key === "index_pages";
          const max = full ? range.max + STEP : range.max;
          const value = layout[key] ?? max;
          const percent = ((value - range.min) / (max - range.min)) * 100;
          const shown = full && layout.index_pages === null ? "full" : `${value} px`;
          return (
            <div key={key} className="set-width">
              <span>{label}</span>
              <span className="k-rng" style={{ "--v": `${percent}%` } as CSSProperties}>
                <i />
                <u />
                <b />
                <input
                  type="range"
                  aria-label={label}
                  aria-valuetext={shown}
                  min={range.min}
                  max={max}
                  step={STEP}
                  value={value}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setLayout((prev) => ({ ...prev, [key]: full && next > range.max ? null : next }));
                  }}
                />
              </span>
              <span className="num">{shown}</span>
            </div>
          );
        })}
      </div>
      <div className="k-fld">
        <span className="k-fld-l">Rails on post pages</span>
        <Segmented<PostRails>
          label="Rails on post pages"
          value={layout.post_rails}
          options={[
            { value: "both", label: "Both" },
            { value: "contents-only", label: "Contents only" },
            { value: "none", label: "None" },
          ]}
          onChange={(post_rails) => setLayout((prev) => ({ ...prev, post_rails }))}
        />
      </div>
    </section>
  );
}
