"use client";

import { useEffect, useState } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import { fetchCustomThemes, saveCustomThemes } from "../../../../lib/siteTheme";
import { validateCustomTheme, type CustomTheme } from "../../../../lib/customTheme";
import {
  PAGE_OVERRIDE_DEFS,
  type PageOverride,
  type PageOverrideKey,
  type ThemeKey,
  type ThemeValue,
  applyThemeForPath,
  isThemeKey,
  persistSiteTheme,
  resolveAuto,
  SITE_THEME_FALLBACK,
  previewAccent,
  previewTheme,
  readPageOverrides,
  themeLabel,
  exportThemeBundle,
  importThemeBundle,
  type ThemeBundle,
} from "../../../../lib/theme";

// ── Theme preset definitions ──────────────────────────────────────────────────

const THEMES = [
  {
    key: "dark" as const,
    name: "Dark",
    bg: "#0d0f12",
    surface: "#13161b",
    border: "#232830",
    text: "#e2e6ee",
    muted: "#6b7280",
    acc: "#00d4a4",
    dots: ["#00d4a4", "#60a5fa", "#a78bfa"],
  },
  {
    key: "light" as const,
    name: "Light",
    bg: "#f6f7f9",
    surface: "#ffffff",
    border: "#e4e8ee",
    text: "#1a1e25",
    muted: "#5b6573",
    acc: "#008f6f",
    dots: ["#008f6f", "#2563eb", "#7c3aed"],
  },
  {
    key: "midnight" as const,
    name: "Midnight",
    bg: "#0b0c1a",
    surface: "#12132a",
    border: "#242648",
    text: "#dfe2f2",
    muted: "#6f7398",
    acc: "#7c8cff",
    dots: ["#7c8cff", "#5e9bff", "#b08cff"],
  },
  {
    key: "sepia" as const,
    name: "Sepia",
    bg: "#f4ecd8",
    surface: "#fbf5e6",
    border: "#e0d4b4",
    text: "#3a2f1c",
    muted: "#7a6b4f",
    acc: "#9c6b1f",
    dots: ["#9c6b1f", "#3f6ea5", "#7a5aa0"],
  },
  {
    key: "matrix" as const,
    name: "Matrix",
    bg: "#040806",
    surface: "#0a120c",
    border: "#16271a",
    text: "#c8f0d4",
    muted: "#5a7a63",
    acc: "#22e06a",
    dots: ["#22e06a", "#22c8e0", "#7ce022"],
  },
  {
    key: "nord" as const,
    name: "Nord",
    bg: "#2e3440",
    surface: "#3b4252",
    border: "#4c566a",
    text: "#eceff4",
    muted: "#a7b0c0",
    acc: "#88c0d0",
    dots: ["#88c0d0", "#81a1c1", "#b48ead"],
  },
  {
    key: "gruvbox" as const,
    name: "Gruvbox",
    bg: "#282828",
    surface: "#32302f",
    border: "#504945",
    text: "#ebdbb2",
    muted: "#a89984",
    acc: "#fabd2f",
    dots: ["#fabd2f", "#83a598", "#fe8019"],
  },
  {
    key: "dracula" as const,
    name: "Dracula",
    bg: "#282a36",
    surface: "#343746",
    border: "#44475a",
    text: "#f8f8f2",
    muted: "#a6a8bd",
    acc: "#bd93f9",
    dots: ["#bd93f9", "#ff79c6", "#50fa7b"],
  },
  {
    key: "rose" as const,
    name: "Rosé Pine",
    bg: "#191724",
    surface: "#1f1d2e",
    border: "#403d52",
    text: "#e0def4",
    muted: "#908caa",
    acc: "#ebbcba",
    dots: ["#ebbcba", "#c4a7e7", "#eb6f92"],
  },
  {
    key: "nord-light" as const,
    name: "Nord Light",
    bg: "#eceff4",
    surface: "#e5e9f0",
    border: "#c2cad8",
    text: "#2e3440",
    muted: "#4c566a",
    acc: "#5e81ac",
    dots: ["#5e81ac", "#81a1c1", "#b48ead"],
  },
  {
    key: "gruvbox-light" as const,
    name: "Gruvbox Light",
    bg: "#fbf1c7",
    surface: "#f2e5bc",
    border: "#d5c4a1",
    text: "#3c3836",
    muted: "#665c54",
    acc: "#b57614",
    dots: ["#b57614", "#076678", "#af3a03"],
  },
  {
    key: "dracula-light" as const,
    name: "Dracula (Alucard)",
    bg: "#f5f5ee",
    surface: "#ffffff",
    border: "#dcdcdc",
    text: "#1f1f1f",
    muted: "#565658",
    acc: "#644ac9",
    dots: ["#644ac9", "#a3144d", "#14710a"],
  },
  {
    key: "rose-light" as const,
    name: "Rosé Pine Dawn",
    bg: "#faf4ed",
    surface: "#fffaf3",
    border: "#dfdad9",
    text: "#575279",
    muted: "#797593",
    acc: "#d7827e",
    dots: ["#d7827e", "#907aa9", "#b4637a"],
  },
];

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

type SavedSnapshot = {
  theme: ThemeValue;
  accent: string;
  overrides: Partial<Record<PageOverrideKey, PageOverride | null>>;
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

function displayOverride(key: PageOverrideKey, draft: Partial<Record<PageOverrideKey, PageOverride | null>>) {
  if (key in draft) {
    const val = draft[key];
    if (!val) return undefined;
    return val;
  }
  return readPageOverrides()[key];
}

export default function ThemeSettingsPage() {
  const [selectedTheme, setSelectedTheme] = useState<ThemeValue>("dark");
  const [accent, setAccent] = useState("#00d4a4");
  const [pageDraft, setPageDraft] = useState<Partial<Record<PageOverrideKey, PageOverride | null>>>({});
  const [savedSnapshot, setSavedSnapshot] = useState<SavedSnapshot | null>(null);
  const [saved, setSaved] = useState(false);
  const [editingOverride, setEditingOverride] = useState<PageOverrideKey | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);

  useEffect(() => {
    const site = window.__siteTheme ?? SITE_THEME_FALLBACK;
    const theme: ThemeValue = resolveAuto(site.theme);
    const overrides = site.page_overrides as Partial<Record<PageOverrideKey, PageOverride | null>>;
    setSelectedTheme(theme);
    setAccent(site.accent);
    setPageDraft(overrides);
    setSavedSnapshot({ theme, accent: site.accent, overrides });
    void fetchCustomThemes().then(setCustomThemes);
    // Deliberately no preview on mount: the persisted theme is already applied, and
    // previewing here would visibly switch the theme just by opening this page.
    // Leaving without saving reverts any preview back to what's persisted.
    return () => applyThemeForPath(window.location.pathname);
  }, []);

  // Built-in swatches plus a card per custom theme, so both pick the same way.
  const themeCards = [
    ...THEMES,
    ...customThemes.map((c) => ({
      key: c.slug,
      name: c.name,
      bg: c.bg,
      surface: c.surface,
      border: `color-mix(in srgb, ${c.bg}, ${c.text} 16%)`,
      text: c.text,
      muted: `color-mix(in srgb, ${c.text}, ${c.bg} 45%)`,
      acc: c.accent,
      dots: [c.accent, c.accent, c.accent],
    })),
  ];

  function pickTheme(key: string) {
    setSelectedTheme(key);
    setSaved(false);
    applyThemePreview(key);
    // Adopt the theme's signature accent so each theme reads as itself — without this,
    // Matrix and Midnight looked identical because both kept the previously-set accent.
    // The accent stays freely customisable afterward.
    const card = themeCards.find((t) => t.key === key);
    if (card) {
      setAccent(card.acc);
      applyAccentPreview(card.acc);
    }
  }

  function pickAccent(hex: string) {
    setAccent(hex);
    setSaved(false);
    applyAccentPreview(hex);
  }

  // Custom themes save immediately (independent of the site-default draft above), so the
  // new palette is a selectable card at once.
  async function createCustom(theme: CustomTheme) {
    const next = [...customThemes, theme];
    await saveCustomThemes(next);
    setCustomThemes(next);
    pickTheme(theme.slug);
  }

  async function deleteCustom(slug: string) {
    const next = customThemes.filter((c) => c.slug !== slug);
    await saveCustomThemes(next);
    setCustomThemes(next);
    if (selectedTheme === slug) pickTheme("dark");
  }

  function customizePage(key: PageOverrideKey) {
    const next: PageOverride =
      key === "posts"
        ? { theme: selectedTheme, accent: "per-topic" }
        : { theme: selectedTheme, accent };
    setPageDraft((prev) => ({ ...prev, [key]: next }));
    setSaved(false);
  }

  function resetPage(key: PageOverrideKey) {
    setPageDraft((prev) => ({ ...prev, [key]: null }));
    setSaved(false);
  }

  async function save() {
    setSaveError(null);
    try {
      await persistSiteTheme(selectedTheme, accent, toServerOverrides(pageDraft));
    } catch (err) {
      // Leave the preview as-is so the owner can retry without losing their edits.
      setSaveError(String(err));
      return;
    }
    setSavedSnapshot({ theme: selectedTheme, accent, overrides: pageDraft });
    applyThemeForPath(window.location.pathname);
    window.dispatchEvent(new Event("theme-updated"));
    setSaved(true);
  }

  function discard() {
    if (!savedSnapshot) return;
    setSaveError(null);
    setSelectedTheme(savedSnapshot.theme);
    setAccent(savedSnapshot.accent);
    setPageDraft(savedSnapshot.overrides);
    // Nothing was written to the server, so discarding is a pure local revert.
    applyThemePreview(savedSnapshot.theme);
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
        try {
          const bundle = JSON.parse(String(reader.result)) as ThemeBundle;
          importThemeBundle(bundle);
          const theme: ThemeKey = isThemeKey(bundle.theme) ? bundle.theme : "dark";
          setSelectedTheme(theme);
          setAccent(bundle.accent);
          setPageDraft(bundle.pageOverrides ?? {});
          setSavedSnapshot({ theme, accent: bundle.accent, overrides: bundle.pageOverrides ?? {} });
          applyThemePreview(theme);
          applyAccentPreview(bundle.accent);
          setSaved(true);
        } catch {
          alert("Invalid theme file.");
        }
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

  const themeObj = THEMES.find((t) => t.key === selectedTheme) ?? THEMES[0];
  const previewAccBg = accent + "18";
  const previewBorderColor = accent + "40";

  return (
    <AdminSettingsShell active="theme">
        <div className="ts-page-title">Theme</div>
        <div className="ts-page-sub">
          Controls appearance for all public-facing pages. Per-page overrides available below.
        </div>

        <div className="ts-layout">
        <div className="ts-controls-col">
        <div className="ts-sec-h">preset</div>
        <div className="ts-theme-grid">
          {themeCards.map((t) => (
            <div
              key={t.key}
              className={`ts-theme-card${selectedTheme === t.key ? " ts-selected" : ""}`}
              onClick={() => pickTheme(t.key)}
            >
              <div className="ts-tc-preview" style={{ background: t.bg }}>
                <div className="ts-tc-bar" style={{ background: t.acc }} />
                <div className="ts-tc-bar s" style={{ background: t.border }} />
                <div className="ts-tc-line" style={{ background: t.surface, width: "80%" }} />
                <div className="ts-tc-line" style={{ background: t.surface, width: "55%" }} />
                <div className="ts-tc-dots">
                  {t.dots.map((d, i) => (
                    <div key={i} className="ts-tc-dot" style={{ background: d }} />
                  ))}
                </div>
              </div>
              <div
                className="ts-tc-footer"
                style={{ background: t.surface, borderTop: `1px solid ${t.border}` }}
              >
                <span className="ts-tc-name">{t.name}</span>
                {customThemes.some((c) => c.slug === t.key) && (
                  <button
                    type="button"
                    className="ts-tc-del"
                    title="Delete custom theme"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteCustom(t.key);
                    }}
                  >
                    ✕
                  </button>
                )}
                <span className="ts-tc-check">✓</span>
              </div>
            </div>
          ))}
        </div>

        <ThemeBuilder existing={customThemes} onCreate={createCustom} />
        </div>

        <div className="ts-preview-col">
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

        <div className="ts-sec-h">accent color</div>
        <div className="ts-accent-panel">
          <div className="ts-accent-row">
            <span className="ts-acc-label">presets</span>
            <div className="ts-acc-swatches">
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
                <input type="color" value={accent} onChange={(e) => pickAccent(e.target.value)} />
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
                <strong>Unsaved changes</strong> — theme: {themeObj.name} · accent: {accent}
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
          <span className="slug-preview">{slug ? `saved as "${slug}"` : "name it to save"}</span>
          <button type="button" className="btn primary" disabled={busy || !slug} onClick={() => void submit()}>
            {busy ? "saving…" : "add theme"}
          </button>
        </div>
        {error && <div className="media-error">{error}</div>}
      </div>
    </>
  );
}
