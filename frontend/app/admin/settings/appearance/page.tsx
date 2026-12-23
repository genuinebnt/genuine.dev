"use client";

import { useEffect, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged, rebaseDraft } from "../../../../lib/admin/settingsDraft";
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
  SITE_THEME_FALLBACK,
  THEME_FAMILIES,
  currentTheme,
  defaultLook,
  familyOfVariant,
  isLightTheme,
  keepLook,
  persistSiteTheme,
  pickableFamilies,
  resolveFamily,
  type DefaultLook,
  type ReaderLook,
  type SiteTheme,
  type ThemeFamily,
  type ThemeMode,
} from "../../../../lib/theme";
import { AccentSwatches } from "../../../../components/appearance/AccentSwatches";
import { FamilyCards } from "../../../../components/appearance/FamilyCards";
import { ThemePreview } from "../../../../components/appearance/ThemePreview";
import { Select } from "@/components/ui/Select";
import { Slider } from "@/components/ui/Slider";
import { PALETTE_BY_KEY } from "@/lib/themePalettes";
import { LayoutPreview } from "@/components/admin/settings/LayoutPreview";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { useAdopt } from "../../../../hooks/useAdopt";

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

/** The theme and font settings side by side, so one count covers both. */
const lookFields = (look: Look) => ({ ...look.theme, ...look.fonts });

/** The theme with an edit laid over it. Readers can always pick a default, so the list keeps both, in catalogue order. */
function withDefaultsOffered(theme: SiteTheme): SiteTheme {
  const required = [theme.dark_theme, theme.light_theme];
  return { ...theme, reader_families: THEME_FAMILIES.map((f) => f.key).filter((key) => theme.reader_families.includes(key) || required.includes(key)) };
}

/** What a visitor sees in one mode until they pick something: the theme and its accent, edited and reset as one row. */
function DefaultLookField({ id, light, saved, theme, families, onChange }: { id: string; light: boolean; saved: SiteTheme; theme: SiteTheme; families: ThemeFamily[]; onChange: (patch: Partial<SiteTheme>) => void }) {
  const mode = light ? "Light mode" : "Dark mode";
  const was = defaultLook(saved, light);
  const look = defaultLook(theme, light);
  const change = ({ family, accent }: DefaultLook) => onChange(light ? { light_theme: family, light_accent: accent } : { dark_theme: family, dark_accent: accent });
  return (
    <SettingField
      id={id}
      label={mode}
      help={`What visitors see in ${mode.toLowerCase()}.`}
      wide
      changed={look.family !== was.family || look.accent !== was.accent}
      onReset={() => change(was)}
    >
      <div className="set-look">
        <FamilyCards label={`${mode} theme`} families={families} light={light} value={look.family} onChange={(family) => change({ ...look, family })} />
        <AccentSwatches
          label={`${mode} accent`}
          accent={look.accent ?? ""}
          own={{ light, colour: PALETTE_BY_KEY[resolveFamily(look.family, light)].acc }}
          onChange={(accent) => change({ ...look, accent: accent || null })}
        />
      </div>
    </SettingField>
  );
}

function AppearancePanel() {
  const [saved, setSaved] = useState<Look>({ theme: SITE_THEME_FALLBACK, fonts: DEFAULT_FONT_SETTINGS });
  const [look, setLook] = useState<Look>(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The mode the preview shows; null is the one this page is in. A look being edited comes into view. */
  const [previewLight, setPreviewLight] = useState<boolean | null>(null);

  useEffect(() => {
    void Promise.all([fetchSiteTheme(), fetchFontSettings()]).then(([theme, fonts]) => {
      setSaved({ theme, fonts });
      setLook({ theme, fonts });
    });
  }, []);
  // Theme and fonts are one form, so each is rebased on its own fields.
  const adopt = useAdopt(saved, setSaved, setLook, (was, typed, now) => ({ theme: rebaseDraft(was.theme, typed.theme, now.theme), fonts: rebaseDraft(was.fonts, typed.fonts, now.fonts) }));
  useSiteChanges(["settings"], () => Promise.all([fetchSiteTheme(), fetchFontSettings()]).then(([theme, fonts]) => adopt({ theme, fonts })));

  const setTheme = (patch: Partial<SiteTheme>) => setLook((prev) => ({ ...prev, theme: withDefaultsOffered({ ...prev.theme, ...patch }) }));
  const setFonts = (patch: Partial<FontSettings>) => setLook((prev) => ({ ...prev, fonts: { ...prev.fonts, ...patch } }));

  function editLook(patch: Partial<SiteTheme>, light: boolean) {
    setTheme(patch);
    setPreviewLight(light);
  }

  function editMode(default_mode: ThemeMode) {
    setTheme({ default_mode });
    setPreviewLight(default_mode === "system" ? null : default_mode === "light");
  }

  const isDefault = (key: string) => key === look.theme.dark_theme || key === look.theme.light_theme;

  function toggleReaderFamily(key: string) {
    const picks = look.theme.reader_families;
    setTheme({ reader_families: picks.includes(key) ? picks.filter((k) => k !== key) : [...picks, key] });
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

  useSettingsDraft({
    changes: countChanges(lookFields(saved), lookFields(look)),
    saving,
    error,
    onSave: save,
    onDiscard: () => setLook(saved),
  });

  const themeField = (key: keyof SiteTheme) => ({ changed: isChanged(saved.theme, look.theme, key) });
  const fontField = <K extends keyof FontSettings>(key: K) => ({
    changed: isChanged(saved.fonts, look.fonts, key),
    onReset: () => setFonts({ [key]: saved.fonts[key] }),
  });
  const looks = {
    saved: saved.theme,
    theme: look.theme,
    families: THEME_FAMILIES.filter((f) => look.theme.reader_families.includes(f.key)),
  };

  return (
    <>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Appearance</span>
        </h5>
        <SettingField
          id="default-mode"
          label="Opens in"
          help="The mode a visitor sees first. System follows their device, and they can switch at any time."
          {...themeField("default_mode")}
          onReset={() => editMode(saved.theme.default_mode)}
        >
          <Segmented<ThemeMode>
            label="Opens in"
            value={look.theme.default_mode}
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            onChange={editMode}
          />
        </SettingField>
        <DefaultLookField id="default-light" light {...looks} onChange={(patch) => editLook(patch, true)} />
        <DefaultLookField id="default-dark" light={false} {...looks} onChange={(patch) => editLook(patch, false)} />
        <SettingField
          id="reader-themes"
          label="Themes readers can pick"
          help="The header's theme picker offers these; the two defaults are always offered."
          wide
          {...themeField("reader_families")}
          onReset={() => setTheme({ reader_families: saved.theme.reader_families })}
        >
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
                  disabled={isDefault(family.key)}
                  data-tip={isDefault(family.key) ? "A default theme is always offered" : undefined}
                  onClick={() => toggleReaderFamily(family.key)}
                >
                  {on && "✓ "}
                  {family.name}
                </button>
              );
            })}
          </div>
        </SettingField>
        <SettingField id="reading-font" label="Reading font" labelFor="font-reading" {...fontField("ui_font")}>
          <Select id="font-reading" value={look.fonts.ui_font} onChange={(ui_font) => setFonts({ ui_font })} options={UI_FONTS.map((font) => ({ value: font.key, label: font.label }))} />
        </SettingField>
        <SettingField id="code-font" label="Code font" labelFor="font-code" {...fontField("code_font")}>
          <Select id="font-code" value={look.fonts.code_font} onChange={(code_font) => setFonts({ code_font })} options={CODE_FONTS.map((font) => ({ value: font.key, label: font.label }))} />
        </SettingField>
        <SettingField id="ligatures" label="Ligatures" help="In prose and code." {...fontField("ligatures_enabled")}>
          <Switch on={look.fonts.ligatures_enabled} label="Ligatures in prose and code" onChange={(on) => setFonts({ ligatures_enabled: on })} />
        </SettingField>
        <SettingField
          id="accent-words"
          label="Animated accent words"
          help="The multicolour words in headings."
          {...themeField("accent_words")}
          onReset={() => setTheme({ accent_words: saved.theme.accent_words })}
        >
          <Switch on={look.theme.accent_words} label="Animated accent words" onChange={(on) => setTheme({ accent_words: on })} />
        </SettingField>
      </section>
      <PreviewPanel site={look.theme} light={previewLight} onMode={setPreviewLight} />
    </>
  );
}

/** The look this browser shows the site in now, kept in step with the header's Appearance menu and `T`. */
function useOwnLook(): ReaderLook {
  const [own, setOwn] = useState<ReaderLook>({ family: SITE_THEME_FALLBACK.dark_theme, light: false, accent: "" });
  useEffect(() => {
    const sync = () => {
      const { theme, accent } = currentTheme();
      setOwn({ family: familyOfVariant(theme), light: isLightTheme(), accent: accent ?? "" });
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-accent"] });
    return () => observer.disconnect();
  }, []);
  return own;
}

/**
 * One of the two default looks drawn as a post, so a choice is seen before it is saved. The button keeps the look on show as
 * the owner's own, in this browser only.
 */
function PreviewPanel({ site, light: wanted, onMode }: { site: SiteTheme; light: boolean | null; onMode: (light: boolean | null) => void }) {
  const own = useOwnLook();
  const light = wanted ?? own.light;
  const { family, accent } = defaultLook(site, light);
  const look: ReaderLook = { family, light, accent: accent ?? "" };
  const isOwn = look.family === own.family && look.light === own.light && look.accent === own.accent;
  // A family readers are not offered yet can't be anyone's own look until it is saved.
  const offered = pickableFamilies().some((f) => f.key === family);

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Preview</span>
      </h5>
      <SettingField id="preview-mode" label="Mode" help="On an article, the topic's colour takes the accent's place.">
        <Segmented
          label="Preview mode"
          value={look.light ? "light" : "dark"}
          options={[
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          onChange={(mode) => onMode(mode === "light")}
        />
      </SettingField>
      <SettingField
        id="own-look"
        label="Your own look"
        help={offered ? "Keeps this theme, mode and accent for you, in this browser. Visitors see no change." : "Save this theme first, then you can use it yourself."}
      >
        <button
          type="button"
          className="k-btn"
          disabled={isOwn || !offered}
          onClick={() => {
            keepLook(look);
            onMode(null);
          }}
        >
          {isOwn ? "In use here" : "Use on this device"}
        </button>
      </SettingField>
      <ThemePreview {...look} />
    </section>
  );
}

/** The Index pages choices board 17 draws; "Full" runs edge to edge. Any other saved width shows none selected. */
const INDEX_CHOICES: { value: string; label: string; width: number | null }[] = [
  { value: "1180", label: "1180", width: 1180 },
  { value: "1440", label: "1440", width: 1440 },
  { value: "full", label: "Full", width: null },
];
const SLIDERS: { key: "reading_column" | "left_rail" | "right_rail"; label: string; help: string }[] = [
  { key: "reading_column", label: "Reading column", help: `Width of article text. Default ${DEFAULT_SITE_LAYOUT.reading_column} px.` },
  { key: "left_rail", label: "Left panel", help: `Side column on the left. Default ${DEFAULT_SITE_LAYOUT.left_rail} px.` },
  { key: "right_rail", label: "Right panel", help: `Side column on the right. Default ${DEFAULT_SITE_LAYOUT.right_rail} px.` },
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
  const adopt = useAdopt(saved, setSaved, setLayout);
  useSiteChanges(["settings"], () => fetchSiteLayout().then(adopt));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveSiteLayout(layout);
      applyLayout(layout);
      setSaved(layout);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(saved, layout),
    saving,
    error,
    onSave: save,
    onDiscard: () => setLayout(saved),
  });

  const field = <K extends keyof SiteLayout>(key: K) => ({
    changed: isChanged(saved, layout, key),
    onReset: () => setLayout((prev) => ({ ...prev, [key]: saved[key] })),
  });

  const indexValue = layout.index_pages === null ? "full" : String(layout.index_pages);
  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Layout · page widths</span>
        <button type="button" onClick={() => setLayout(DEFAULT_SITE_LAYOUT)}>
          reset
        </button>
      </h5>
      <div className="set-lay">
        <div className="set-lay-f">
          {SLIDERS.map(({ key, label, help }) => {
            const range = WIDTH_RANGES[key];
            return (
              <SettingField key={key} id={`width-${key}`} label={label} help={help} wide {...field(key)}>
                <div className="set-range">
                  <Slider
                    label={label}
                    valueText={`${layout[key]} px`}
                    min={range.min}
                    max={range.max}
                    step={STEP}
                    value={layout[key]}
                    onChange={(next) => setLayout((prev) => ({ ...prev, [key]: next }))}
                  />
                  <span className="num">{layout[key]} px</span>
                </div>
              </SettingField>
            );
          })}
          <SettingField id="width-index_pages" label="Index pages" help="Lists, Home, Discover." wide {...field("index_pages")}>
            <Segmented<string>
              label="Index pages"
              value={indexValue}
              options={INDEX_CHOICES.map(({ value, label }) => ({ value, label }))}
              onChange={(value) => setLayout((prev) => ({ ...prev, index_pages: INDEX_CHOICES.find((choice) => choice.value === value)!.width }))}
            />
          </SettingField>
          <SettingField id="post-rails" label="Panels on articles" wide {...field("post_rails")}>
            <Segmented<PostRails>
              label="Panels on articles"
              value={layout.post_rails}
              options={[
                { value: "both", label: "Both" },
                { value: "contents-only", label: "Left" },
                { value: "right", label: "Right" },
                { value: "none", label: "None" },
              ]}
              onChange={(post_rails) => setLayout((prev) => ({ ...prev, post_rails }))}
            />
          </SettingField>
        </div>
        <LayoutPreview layout={layout} />
      </div>
    </section>
  );
}
