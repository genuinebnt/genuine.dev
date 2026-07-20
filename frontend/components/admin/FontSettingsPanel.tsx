"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  CODE_FONTS,
  DEFAULT_FONT_SETTINGS,
  UI_FONTS,
  fontFamilyStack,
  googleFontsQuery,
  previewFonts,
  type CodeFontOption,
  type FontOption,
  type FontSettings,
} from "../../lib/fonts";
import { fetchFontSettings, saveFontSettings } from "../../lib/siteTheme";

const CODE_SAMPLE = [
  "fn retry<T>(op: impl Fn() -> Result<T, Err>) -> T {",
  "    loop {",
  "        match op() {",
  "            Ok(v) if v != Default::default() => return v,",
  "            Ok(_) | Err(_) => continue,",
  "        }",
  "    } // != -> => === !important <= >=",
  "}",
];

// Every catalog font loaded at once here, unlike the public site (only the two
// active picks) — this page needs every option renderable for a live compare.
const CATALOG_FONTS_QUERY = googleFontsQuery([...UI_FONTS, ...CODE_FONTS]);

export default function FontSettingsPanel() {
  const [fonts, setFonts] = useState<FontSettings>(DEFAULT_FONT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const initialFonts = useRef<FontSettings>(DEFAULT_FONT_SETTINGS);

  // Full catalog loaded once, so every font card in this page can render a real
  // preview instead of a fallback face — the public site never pays this cost.
  useEffect(() => {
    if (!CATALOG_FONTS_QUERY || document.getElementById("ts-font-catalog-link")) return;
    const link = document.createElement("link");
    link.id = "ts-font-catalog-link";
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${CATALOG_FONTS_QUERY}&display=swap`;
    document.head.appendChild(link);
  }, []);

  useEffect(() => {
    void fetchFontSettings().then((f) => {
      initialFonts.current = f;
      setFonts(f);
    });
    // Leaving the page restores whatever was actually persisted — this panel's
    // in-progress picks are a preview, never a silent write.
    return () => previewFonts(initialFonts.current);
  }, []);

  useEffect(() => {
    previewFonts(fonts);
  }, [fonts]);

  const codeFont = CODE_FONTS.find((f) => f.key === fonts.code_font) ?? CODE_FONTS[0];
  const ligaturesAvailable = codeFont.hasLigatures;

  function pickUiFont(key: string) {
    setFonts((prev) => ({ ...prev, ui_font: key }));
    setSaved(false);
  }

  function pickCodeFont(key: string) {
    const next = CODE_FONTS.find((f) => f.key === key) ?? CODE_FONTS[0];
    setFonts((prev) => ({ ...prev, code_font: key, ligatures_enabled: next.hasLigatures ? prev.ligatures_enabled : false }));
    setSaved(false);
  }

  function toggleLigatures() {
    setFonts((prev) => ({ ...prev, ligatures_enabled: !prev.ligatures_enabled }));
    setSaved(false);
  }

  function toggleUseCodeFontForUi() {
    setFonts((prev) => ({ ...prev, use_code_font_for_ui: !prev.use_code_font_for_ui }));
    setSaved(false);
  }

  async function save() {
    setSaveError(null);
    try {
      await saveFontSettings(fonts);
    } catch (err) {
      setSaveError(String(err));
      return;
    }
    initialFonts.current = fonts;
    window.dispatchEvent(new Event("theme-updated"));
    setSaved(true);
  }

  function discard() {
    setSaveError(null);
    setFonts(initialFonts.current);
    setSaved(true);
  }

  return (
    <>
      <div className="ts-sec-h">
        interface font
        {fonts.use_code_font_for_ui && <span className="ts-font-overridden"> — overridden by coding font</span>}
      </div>
      <div className={`ts-font-grid${fonts.use_code_font_for_ui ? " ts-font-grid-disabled" : ""}`}>
        {UI_FONTS.map((f) => (
          <FontCard
            key={f.key}
            font={f}
            selected={fonts.ui_font === f.key}
            onClick={() => pickUiFont(f.key)}
            sampleStyle={{ fontFamily: fontFamilyStack(f, "system-ui, sans-serif") }}
          />
        ))}
      </div>

      <div className="ts-sec-h">coding font</div>
      <div className="ts-font-grid">
        {CODE_FONTS.map((f) => (
          <FontCard
            key={f.key}
            font={f}
            selected={fonts.code_font === f.key}
            onClick={() => pickCodeFont(f.key)}
            monospace
            nerdFont={f.nerdFontFamily !== null}
            sampleStyle={{
              fontFamily: fontFamilyStack(f, "ui-monospace, monospace"),
              fontFeatureSettings: fonts.ligatures_enabled && fonts.code_font === f.key ? undefined : "normal",
              fontVariantLigatures: f.hasLigatures ? "normal" : "none",
            }}
          />
        ))}
      </div>

      <div className="ts-font-toggles">
        <div
          className={`ts-toggle-row${ligaturesAvailable ? "" : " ts-toggle-disabled"}`}
          onClick={ligaturesAvailable ? toggleLigatures : undefined}
        >
          <span
            className={`ts-toggle-switch${fonts.ligatures_enabled && ligaturesAvailable ? " ts-on" : ""}`}
            role="switch"
            aria-checked={fonts.ligatures_enabled && ligaturesAvailable}
          >
            <span className="ts-toggle-knob" />
          </span>
          <span className="ts-toggle-label">
            Ligatures
            <span className="ts-toggle-sub">
              {ligaturesAvailable
                ? "Renders != -> => as merged glyphs in code blocks."
                : `${codeFont.label} has no ligature glyphs — nothing to toggle.`}
            </span>
          </span>
        </div>

        <div className="ts-toggle-row" onClick={toggleUseCodeFontForUi}>
          <span className={`ts-toggle-switch${fonts.use_code_font_for_ui ? " ts-on" : ""}`} role="switch" aria-checked={fonts.use_code_font_for_ui}>
            <span className="ts-toggle-knob" />
          </span>
          <span className="ts-toggle-label">
            Use coding font everywhere
            <span className="ts-toggle-sub">Overrides the interface font above with {codeFont.label} site-wide — the all-monospace look.</span>
          </span>
        </div>
      </div>

      <div className="ts-sec-h">editor / code-block preview</div>
      <div className="code ts-editor-preview">
        <div className="chead">
          <span className="cfile">retry.rs</span>
          <span className="ccopy">copy</span>
        </div>
        <pre>
          {CODE_SAMPLE.map((line, i) => (
            <div className="code-line" key={i}>
              <span className="ln">{i + 1}</span>
              <span className="code-txt">{line}</span>
            </div>
          ))}
        </pre>
      </div>

      <div className="ts-save-bar">
        <span className="ts-save-bar-txt">
          {saved ? "Fonts saved." : (
            <>
              <strong>Unsaved changes</strong> — {(fonts.use_code_font_for_ui ? codeFont : UI_FONTS.find((f) => f.key === fonts.ui_font))?.label} · {codeFont.label}
            </>
          )}
        </span>
        {saveError && <span className="ts-toggle-sub" style={{ color: "var(--warn)" }}>{saveError}</span>}
        <button type="button" className="ts-btn-lg ts-ghost" onClick={discard}>
          Discard
        </button>
        <button type="button" className="ts-btn-lg ts-primary" onClick={() => void save()}>
          Save fonts
        </button>
      </div>
    </>
  );
}

function FontCard({
  font,
  selected,
  onClick,
  sampleStyle,
  monospace,
  nerdFont,
}: {
  font: FontOption | CodeFontOption;
  selected: boolean;
  onClick: () => void;
  sampleStyle: CSSProperties;
  monospace?: boolean;
  nerdFont?: boolean;
}) {
  return (
    <div className={`ts-font-card${selected ? " ts-selected" : ""}`} onClick={onClick}>
      <div className="ts-font-card-head">
        <span className="ts-font-card-name">{font.label}</span>
        <span className="ts-font-card-badges">
          {monospace && font.hasLigatures && <span className="ts-font-badge lig">liga</span>}
          {monospace && nerdFont && <span className="ts-font-badge nerd">nerd</span>}
        </span>
      </div>
      <div className={`ts-font-card-sample${monospace ? " mono" : ""}`} style={sampleStyle}>
        {font.previewText}
      </div>
      <span className="ts-tc-check">✓</span>
    </div>
  );
}
