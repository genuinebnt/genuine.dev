"use client";

import { useEffect, useState } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import FontSettingsPanel from "../../../../components/admin/FontSettingsPanel";
import { fetchCustomThemes, saveCustomThemes } from "../../../../lib/siteTheme";
import { parseWildTheme, validateCustomTheme, type CustomTheme } from "../../../../lib/customTheme";
import { THEME_PALETTES, PALETTE_BY_KEY } from "../../../../lib/themePalettes";
import {
  PAGE_OVERRIDE_DEFS,
  THEME_FAMILIES,
  type PageOverride,
  type PageOverrideKey,
  type ThemeMode,
  applyThemeForPath,
  persistSiteTheme,
  resolveFamily,
  SITE_THEME_FALLBACK,
  previewAccent,
  previewTheme,
  themeLabel,
  exportThemeBundle,
  importThemeBundle,
  type ThemeBundle,
  clearSessionTheme,
} from "../../../../lib/theme";

const ACCENT_PRESETS = [
  { color: "#00d4a4", title: "NotiQ green (default)" },
  { color: "#f0703c", title: "rust orange" },
  { color: "#60a5fa", title: "blue" },
  { color: "#a78bfa", title: "purple" },
  { color: "#e879f9", title: "pink" },
  { color: "#ef5350", title: "red" },
  { color: "#f59e0b", title: "amber" },
];

function applyThemePreview(key: string) {
  previewTheme(key);
}

function applyAccentPreview(hex: string) {
  previewAccent(hex);
}

type PageDraft = Partial<Record<PageOverrideKey, PageOverride | null>>;
/** Per-family snapshots of `pageDraft`, so switching families back and forth restores
 *  each family's own overrides instead of losing them or leaking into another family. */
type FamilyOverrideHistory = Partial<Record<string, PageDraft>>;

type SavedSnapshot = {
  family: string;
  mode: ThemeMode;
  accent: string;
  overrides: PageDraft;
  history: FamilyOverrideHistory;
};

/**
 * The draft uses `null` for "this page has no override" (switching off a built-in
 * default). The server has no nulls: an empty object carries the same meaning, and an
 * absent key means "fall back to the code default".
 */
function toServerOverrides(
  draft: Partial<Record<PageOverrideKey, PageOverride | null>>,
): Partial<Record<PageOverrideKey, PageOverride>> {
  const out: Partial<Record<PageOverrideKey, PageOverride>> = {};
  for (const [key, value] of Object.entries(draft) as [PageOverrideKey, PageOverride | null][]) {
    out[key] = value ?? {};
  }
  return out;
}

/** The built-in defaults only (no persisted data) — the starting draft for a family with
 *  no saved history of its own. `pageDraft` is always self-contained after this: no
 *  fallback to whatever's globally persisted, which would leak another family's override
 *  in as soon as a key was merely absent from the current family's draft. */
function defaultDraft(): PageDraft {
  return Object.fromEntries(
    PAGE_OVERRIDE_DEFS.filter((d) => d.defaultOverride).map((d) => [d.key, d.defaultOverride]),
  );
}

function displayOverride(key: PageOverrideKey, draft: PageDraft) {
  return draft[key] ?? undefined;
}

export default function ThemeSettingsPage() {
  const [selectedFamily, setSelectedFamily] = useState<string>("default");
  const [mode, setMode] = useState<ThemeMode>("auto");
  const [accent, setAccent] = useState("#00d4a4");
  const [pageDraft, setPageDraft] = useState<PageDraft>({});
  const [familyHistory, setFamilyHistory] = useState<FamilyOverrideHistory>({});
  const [savedSnapshot, setSavedSnapshot] = useState<SavedSnapshot | null>(null);
  const [saved, setSaved] = useState(false);
  const [editingOverride, setEditingOverride] = useState<PageOverrideKey | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);

  const systemLight =
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches;
  const customSlugs = customThemes.map((c) => c.slug);

  useEffect(() => {
    const site = window.__siteTheme ?? SITE_THEME_FALLBACK;
    // Built-in defaults (Projects' accent, Posts' per-topic) first, then whatever's
    // actually persisted for this family — an explicit save (including an explicit
    // reset-to-null) always wins over the code default.
    const overrides: PageDraft = { ...defaultDraft(), ...(site.page_overrides as PageDraft) };
    // The server's snapshot might be stale for the *active* family (e.g. an older save
    // before this feature existed) — the live `page_overrides` is always the freshest
    // copy for `site.theme`, so it wins over whatever `family_overrides` has for it.
    const history: FamilyOverrideHistory = { ...site.family_overrides, [site.theme]: overrides };
    setSelectedFamily(site.theme);
    setMode(site.mode ?? "auto");
    setAccent(site.accent);
    setPageDraft(overrides);
    setFamilyHistory(history);
    setSavedSnapshot({ family: site.theme, mode: site.mode ?? "auto", accent: site.accent, overrides, history });
    void fetchCustomThemes().then(setCustomThemes);
    // Deliberately no preview on mount: the persisted theme is already applied, and
    // previewing here would visibly switch the theme just by opening this page.
    return () => applyThemeForPath(window.location.pathname);
  }, []);

  // The variant of a family for the current mode (custom themes are their own variant).
  const paletteFor = (familyKey: string) => {
    const variant = resolveFamily(familyKey, mode, systemLight, customSlugs);
    const custom = customThemes.find((c) => c.slug === familyKey);
    if (custom) {
      return {
        key: custom.slug,
        name: custom.name,
        bg: custom.bg,
        surface: custom.surface,
        border: `color-mix(in srgb, ${custom.bg}, ${custom.text} 16%)`,
        text: custom.text,
        muted: `color-mix(in srgb, ${custom.text}, ${custom.bg} 45%)`,
        acc: custom.accent,
        dots: [custom.accent, custom.accent, custom.accent],
      };
    }
    return PALETTE_BY_KEY[variant] ?? THEME_PALETTES[0];
  };

  // One card per family (built-ins + customs). Each card shows both variants split
  // 50/50, so it's clear the family has a dark and a light side.
  const familyCards = [
    ...THEME_FAMILIES.map((f) => ({
      family: f.key,
      name: f.name,
      dark: f.dark ? PALETTE_BY_KEY[f.dark] : undefined,
      light: f.light ? PALETTE_BY_KEY[f.light] : undefined,
      custom: false,
    })),
    ...customThemes.map((c) => {
      const p = paletteFor(c.slug);
      const light = c.bg && parseInt(c.bg.slice(1), 16) > 0x888888;
      return { family: c.slug, name: c.name, dark: light ? undefined : p, light: light ? p : undefined, custom: true };
    }),
  ];

  function applyFamily(familyKey: string, nextMode: ThemeMode) {
    const variant = resolveFamily(familyKey, nextMode, systemLight, customSlugs);
    applyThemePreview(variant);
    // A new family starts on its own accent (empty), not a copy of its dark variant's:
    // copying made every light variant inherit the dark accent.
    setAccent("");
    applyAccentPreview("");
  }

  function pickFamily(familyKey: string) {
    if (familyKey === selectedFamily) return;
    // Per-page overrides are saved per family: switching away snapshots the current
    // family's draft, and switching to a family customised before restores its own
    // overrides — a family never sees another family's leftovers.
    setFamilyHistory((prev) => ({ ...prev, [selectedFamily]: pageDraft }));
    setPageDraft(familyHistory[familyKey] ?? defaultDraft());
    setSelectedFamily(familyKey);
    setSaved(false);
    applyFamily(familyKey, mode);
  }

  function pickMode(nextMode: ThemeMode) {
    setMode(nextMode);
    setSaved(false);
    applyFamily(selectedFamily, nextMode);
  }

  function pickAccent(hex: string) {
    setAccent(hex);
    setSaved(false);
    applyAccentPreview(hex);
  }

  async function createCustom(theme: CustomTheme) {
    const next = [...customThemes, theme];
    await saveCustomThemes(next);
    setCustomThemes(next);
    pickFamily(theme.slug);
  }

  async function deleteCustom(slug: string) {
    const next = customThemes.filter((c) => c.slug !== slug);
    await saveCustomThemes(next);
    setCustomThemes(next);
    if (selectedFamily === slug) pickFamily("default");
  }

  function customizePage(key: PageOverrideKey) {
    const next: PageOverride =
      key === "posts"
        ? { theme: selectedFamily, accent: "per-topic" }
        : { theme: selectedFamily, accent };
    setPageDraft((prev) => ({ ...prev, [key]: next }));
    setSaved(false);
  }

  function resetPage(key: PageOverrideKey) {
    setPageDraft((prev) => ({ ...prev, [key]: null }));
    setSaved(false);
  }

  async function save() {
    setSaveError(null);
    const history: FamilyOverrideHistory = { ...familyHistory, [selectedFamily]: pageDraft };
    const serverHistory = Object.fromEntries(
      Object.entries(history).map(([family, draft]) => [family, toServerOverrides(draft ?? {})]),
    );
    try {
      await persistSiteTheme(selectedFamily, accent, toServerOverrides(pageDraft), mode, serverHistory);
    } catch (err) {
      // Leave the preview as-is so the owner can retry without losing their edits.
      setSaveError(String(err));
      return;
    }
    setFamilyHistory(history);
    setSavedSnapshot({ family: selectedFamily, mode, accent, overrides: pageDraft, history });
    // A navbar preview outranks the site theme by design (session > page override >
    // site), so without this a theme saved here applies to nothing visible for the
    // rest of the session — the owner saves and sees no change. Saving *is* the
    // decision the preview was standing in for, so it ends the preview.
    // `clearSessionTheme` re-applies the route theme itself.
    clearSessionTheme();
    window.dispatchEvent(new Event("theme-updated"));
    setSaved(true);
  }

  function discard() {
    if (!savedSnapshot) return;
    setSaveError(null);
    setSelectedFamily(savedSnapshot.family);
    setMode(savedSnapshot.mode);
    setAccent(savedSnapshot.accent);
    setPageDraft(savedSnapshot.overrides);
    setFamilyHistory(savedSnapshot.history);
    // Nothing was written to the server, so discarding is a pure local revert.
    applyFamily(savedSnapshot.family, savedSnapshot.mode);
    applyAccentPreview(savedSnapshot.accent);
    applyThemeForPath(window.location.pathname);
    setSaved(true);
  }

  function exportTheme() {
    const bundle = exportThemeBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "genuine-theme.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function importTheme() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        void (async () => {
          try {
            const bundle = JSON.parse(String(reader.result)) as ThemeBundle;
            await importThemeBundle(bundle);
            const family = bundle.theme;
            const m = bundle.mode ?? "auto";
            const overrides = bundle.pageOverrides ?? {};
            const history: FamilyOverrideHistory = { [family]: overrides };
            setSelectedFamily(family);
            setMode(m);
            setAccent(bundle.accent);
            setPageDraft(overrides);
            setFamilyHistory(history);
            setSavedSnapshot({ family, mode: m, accent: bundle.accent, overrides, history });
            applyFamily(family, m);
            applyAccentPreview(bundle.accent);
            setSaved(true);
          } catch {
            alert("Invalid theme file.");
          }
        })();
      };
      reader.readAsText(file);
    };
    input.click();
  }

  function saveOverrideModal() {
    if (!editingOverride) return;
    customizePage(editingOverride);
    setEditingOverride(null);
  }

  const themeObj = paletteFor(selectedFamily);
  const previewAccBg = accent + "18";
  const previewBorderColor = accent + "40";

  return (
    <AdminSettingsShell active="theme">
        <div className="ts-page-title">Theme</div>
        <div className="ts-page-sub">
          Controls appearance for all public-facing pages. Per-page overrides available below.
        </div>

        <div className="ts-mode-row">
          <span className="ts-sec-h ts-sec-inline">appearance</span>
          <div className="ts-mode-switch" role="radiogroup" aria-label="Appearance mode">
            {(["auto", "dark", "light"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                className={`ts-mode-btn${mode === m ? " on" : ""}`}
                onClick={() => pickMode(m)}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="ts-sec-h">theme</div>
        <div className="ts-theme-grid">
          {familyCards.map((f) => {
            const dp = f.dark ?? f.light ?? THEME_PALETTES[0];
            const lp = f.light ?? f.dark ?? THEME_PALETTES[0];
            return (
            <div
              key={f.family}
              className={`ts-theme-card${selectedFamily === f.family ? " ts-selected" : ""}`}
              onClick={() => pickFamily(f.family)}
            >
              {/* Split preview: dark variant on the left, light on the right. */}
              <div className="ts-tc-preview ts-tc-split">
                <div className="ts-tc-half tc-dark" style={{ background: dp.bg }}>
                  <span className="ts-tc-tag" style={{ color: dp.muted }}>dark</span>
                  <div className="ts-tc-bar" style={{ background: dp.acc }} />
                  <div className="ts-tc-line" style={{ background: dp.surface, width: "70%" }} />
                  <div className="ts-tc-line" style={{ background: dp.border, width: "45%" }} />
                  <div className="ts-tc-dots">
                    {dp.dots.map((d, i) => (
                      <span key={i} className="ts-tc-dot" style={{ background: d }} />
                    ))}
                  </div>
                </div>
                <div className="ts-tc-half tc-light" style={{ background: lp.bg }}>
                  <span className="ts-tc-tag" style={{ color: lp.muted }}>light</span>
                  <div className="ts-tc-bar" style={{ background: lp.acc }} />
                  <div className="ts-tc-line" style={{ background: lp.surface, width: "70%" }} />
                  <div className="ts-tc-line" style={{ background: lp.border, width: "45%" }} />
                  <div className="ts-tc-dots">
                    {lp.dots.map((d, i) => (
                      <span key={i} className="ts-tc-dot" style={{ background: d }} />
                    ))}
                  </div>
                </div>
              </div>
              <div className="ts-tc-footer" style={{ background: dp.surface, borderTop: `1px solid ${dp.border}` }}>
                <span className="ts-tc-name" style={{ color: dp.text }}>{f.name}</span>
                {f.custom && (
                  <button
                    type="button"
                    className="ts-tc-del"
                    title="Delete custom theme"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteCustom(f.family);
                    }}
                  >
                    ✕
                  </button>
                )}
                <span className="ts-tc-check">✓</span>
              </div>
            </div>
          );})}
        </div>

        <ThemeBuilder existing={customThemes} onCreate={createCustom} />

        <div className="ts-sec-h">live preview</div>
        <div className="ts-preview-box">
          <div className="ts-pb-label">genuine.dev — public view</div>
          <div className="ts-pb-body" style={{ background: themeObj.bg }}>
            <div className="ts-pb-nav">
              <span
                className="ts-pb-pill"
                style={{
                  background: previewAccBg,
                  borderColor: previewBorderColor,
                  color: accent,
                }}
              >
                Articles
              </span>
              <span
                className="ts-pb-pill"
                style={{
                  borderColor: "transparent",
                  color: themeObj.muted,
                }}
              >
                Projects
              </span>
              <span
                className="ts-pb-pill"
                style={{
                  borderColor: "transparent",
                  color: themeObj.muted,
                }}
              >
                About
              </span>
            </div>
            <div className="ts-pb-eyebrow" style={{ color: accent }}>
              Rust · Systems · Infosec
            </div>
            <div
              className="ts-pb-h1"
              style={{ color: themeObj.text }}
            >
              I build <span style={{ color: accent }}>systems</span> and write about how they break.
            </div>
            <div
              className="ts-pb-lead"
              style={{ color: themeObj.muted }}
            >
              Backend and distributed systems engineer working mostly in Rust.
            </div>
            <div className="ts-pb-chips">
              <span
                className="ts-pb-chip"
                style={{ background: previewAccBg, borderColor: previewBorderColor, color: accent }}
              >
                active
              </span>
              <span
                className="ts-pb-chip"
                style={{
                  background: themeObj.surface,
                  borderColor: themeObj.border,
                  color: themeObj.muted,
                }}
              >
                Rust
              </span>
            </div>

            {/* A surface card + code + button + a primary CTA, so contrast and the accent
                on interactive elements are all visible at once. */}
            <div
              className="ts-pb-card"
              style={{ background: themeObj.surface, borderColor: themeObj.border }}
            >
              <div className="ts-pb-card-title" style={{ color: themeObj.text }}>
                Building blocks
              </div>
              <div className="ts-pb-card-sub" style={{ color: themeObj.muted }}>
                A card on the surface colour, with muted body text.
              </div>
              <div
                className="ts-pb-code"
                style={{ background: themeObj.bg, borderColor: themeObj.border, color: themeObj.muted }}
              >
                <span style={{ color: accent }}>fn</span> render() {"{ … }"}
              </div>
            </div>
            <div className="ts-pb-actions">
              <span className="ts-pb-btn" style={{ background: accent, color: themeObj.bg }}>
                Read more
              </span>
              <span
                className="ts-pb-btn ghost"
                style={{ borderColor: previewBorderColor, color: accent }}
              >
                Subscribe
              </span>
            </div>
          </div>
        </div>

        <FontSettingsPanel />

        <div className="ts-sec-h">accent color</div>
        <div className="ts-accent-panel">
          <div className="ts-accent-row">
            <span className="ts-acc-label">presets</span>
            <div className="ts-acc-swatches">
              <span
                className={`ts-acc-sw ts-acc-theme${accent === "" ? " ts-active" : ""}`}
                title="Theme default: each family and mode uses its own accent"
                onClick={() => pickAccent("")}
              />
              {ACCENT_PRESETS.map((p) => (
                <span
                  key={p.color}
                  className={`ts-acc-sw${accent === p.color ? " ts-active" : ""}`}
                  style={{ background: p.color }}
                  title={p.title}
                  onClick={() => pickAccent(p.color)}
                />
              ))}
              <div className="ts-color-wrap" title="Custom color">
                <input type="color" value={accent || paletteFor(selectedFamily).acc} onChange={(e) => pickAccent(e.target.value)} />
                <div className="ts-color-dot">+</div>
              </div>
            </div>
          </div>
          <div className="ts-accent-row">
            <span className="ts-acc-label">current</span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  background: accent,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontFamily: "var(--mono)", fontSize: "11px", color: "var(--muted)" }}>
                {accent}
              </span>
              <button
                className="ts-btn-lg ts-ghost"
                style={{ fontSize: "10px", padding: "2px 6px" }}
                onClick={() => pickAccent("#00d4a4")}
              >
                reset
              </button>
            </div>
          </div>
        </div>

        <div className="ts-sec-h">per-page overrides</div>
        <table className="ts-ov-table">
          <thead>
            <tr>
              <th>page</th>
              <th>base theme</th>
              <th>accent</th>
              <th style={{ textAlign: "right" }}>actions</th>
            </tr>
          </thead>
          <tbody>
            {PAGE_OVERRIDE_DEFS.map((def) => {
              const ov = displayOverride(def.key, pageDraft);
              const hasOverride = !!ov;
              const perTopic = ov?.accent === "per-topic";
              return (
                <tr key={def.key}>
                  <td>
                    <div className="ts-ot-page">{def.page}</div>
                    <div className="ts-ot-url">{def.url}</div>
                  </td>
                  <td>
                    {ov?.theme ? (
                      <span className="ts-theme-pill">{themeLabel(ov.theme)}</span>
                    ) : (
                      <span className="ts-theme-pill def">↳ site default</span>
                    )}
                  </td>
                  <td>
                    <div className="ts-ot-acc">
                      <div
                        className="ts-ot-dot"
                        style={{
                          background: perTopic ? "var(--purple)" : (ov?.accent ?? accent),
                          border: perTopic ? "1px dashed var(--border2)" : undefined,
                        }}
                      />
                      <span className="ts-ot-acc-label">
                        {perTopic ? "per-topic (auto)" : ov?.accent ?? "↳ site default"}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="ts-ot-actions">
                      {hasOverride && (
                        <button type="button" className="ts-btn" onClick={() => resetPage(def.key)}>
                          reset
                        </button>
                      )}
                      <button
                        type="button"
                        className="ts-btn ts-edit"
                        onClick={() => setEditingOverride(def.key)}
                      >
                        customize
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="ts-save-bar">
          <span className="ts-save-bar-txt">
            {saved ? (
              "Theme saved."
            ) : (
              <>
                <strong>Unsaved changes</strong> — {THEME_FAMILIES.find((f) => f.key === selectedFamily)?.name ?? selectedFamily} · {mode} · {accent}
              </>
            )}
          </span>
          <button type="button" className="ts-btn-lg ts-ghost" onClick={exportTheme}>
            Export JSON
          </button>
          <button type="button" className="ts-btn-lg ts-ghost" onClick={importTheme}>
            Import JSON
          </button>
          <button type="button" className="ts-btn-lg ts-ghost" onClick={discard}>
            Discard
          </button>
          <button type="button" className="ts-btn-lg ts-primary" onClick={save}>
            Save site theme
          </button>
        </div>

        {editingOverride && (
          <div className="ts-override-modal" onClick={() => setEditingOverride(null)}>
            <div className="ts-override-panel" onClick={(e) => e.stopPropagation()}>
              <div className="ts-page-title" style={{ fontSize: "15px" }}>
                Override — {PAGE_OVERRIDE_DEFS.find((d) => d.key === editingOverride)?.page}
              </div>
              <p className="ts-page-sub">Uses current preset and accent selections for this page.</p>
              <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
                <button type="button" className="ts-btn-lg ts-ghost" onClick={() => setEditingOverride(null)}>
                  Cancel
                </button>
                <button type="button" className="ts-btn-lg ts-primary" onClick={saveOverrideModal}>
                  Apply override
                </button>
              </div>
            </div>
          </div>
        )}
    </AdminSettingsShell>
  );
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 31);
}

const BUILDER_DEFAULT = { name: "", bg: "#0f1720", surface: "#16212e", text: "#dbe4ee", accent: "#4fd1c5" };

/**
 * Create a custom theme from four colours. Everything else in the palette is derived
 * (see lib/customTheme), so the owner only picks background, surface, text and accent.
 */
function ThemeBuilder({
  existing,
  onCreate,
}: {
  existing: CustomTheme[];
  onCreate: (theme: CustomTheme) => Promise<void>;
}) {
  const [draft, setDraft] = useState(BUILDER_DEFAULT);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const slug = slugify(draft.name);
  const theme: CustomTheme = { slug, ...draft };

  // Import a VS Code / base16 / terminal theme JSON and fill the four colours from it.
  function importJson() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseWildTheme(JSON.parse(String(reader.result)));
          if (!parsed) {
            setError("Couldn't read that theme — expected a VS Code, base16, or terminal JSON.");
            return;
          }
          setDraft(parsed);
          setError(null);
        } catch {
          setError("That file isn't valid JSON.");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  async function submit() {
    const problem = validateCustomTheme(theme, existing.map((c) => c.slug));
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreate(theme);
      setDraft(BUILDER_DEFAULT);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  const swatch = (label: string, key: "bg" | "surface" | "text" | "accent") => (
    <label className="ts-build-field">
      <span>{label}</span>
      <span className="ts-build-color">
        <input
          type="color"
          value={draft[key]}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        />
        <span className="ts-build-hex">{draft[key]}</span>
      </span>
    </label>
  );

  return (
    <>
      <div className="ts-sec-h">build a theme</div>
      <div className="ts-builder">
        <div className="ts-build-row">
          <label className="ts-build-field ts-build-name">
            <span>name</span>
            <input
              className="mf-input"
              placeholder="Ocean"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          {swatch("background", "bg")}
          {swatch("surface", "surface")}
          {swatch("text", "text")}
          {swatch("accent", "accent")}
        </div>
        {/* Live preview of the derived palette, so the four picks are judged together. */}
        <div
          className="ts-build-preview"
          style={{ background: draft.bg, color: draft.text, borderColor: `color-mix(in srgb, ${draft.bg}, ${draft.text} 18%)` }}
        >
          <span style={{ color: draft.accent }}>{draft.name || "Untitled"}</span> — the quick brown fox
          <span className="ts-build-dot" style={{ background: draft.surface }} />
          <span className="ts-build-dot" style={{ background: draft.accent }} />
        </div>
        <div className="ts-build-actions">
          <button type="button" className="btn ghost ts-build-import" onClick={importJson}>
            import JSON
          </button>
          <span className="slug-preview ts-build-slug">{slug ? `saved as "${slug}"` : "name it to save"}</span>
          <button type="button" className="btn primary" disabled={busy || !slug} onClick={() => void submit()}>
            {busy ? "saving…" : "add theme"}
          </button>
        </div>
        {error && <div className="media-error">{error}</div>}
      </div>
    </>
  );
}
