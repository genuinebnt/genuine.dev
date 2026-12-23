"use client";

import type { CSSProperties, ReactNode } from "react";
import { FONT_SCALES, writeReadingPrefs, type ReadingPrefs } from "../../lib/siteExtras";
import { currentTheme, familyOfVariant, pickableFamilies, readerMode, setReaderMode, type ThemeMode } from "../../lib/theme";
import { PALETTE_BY_KEY } from "../../lib/themePalettes";
import { FONTS, LINES } from "../post/readingOptions";

const PAGES: { id: ThemeMode | "sepia"; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "sepia", label: "Sepia" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "Auto" },
];
/** The light and the dark page of the theme in use, for the buttons that offer them. */
function pageColours(): CSSProperties {
  const inUse = familyOfVariant(currentTheme().theme);
  const family = pickableFamilies().find((candidate) => candidate.key === inUse);
  const light = PALETTE_BY_KEY[family?.light ?? "genuine-light"];
  const dark = PALETTE_BY_KEY[family?.dark ?? "genuine"];
  return { "--light-bg": light.bg, "--light-fg": light.text, "--dark-bg": dark.bg, "--dark-fg": dark.text } as CSSProperties;
}

/** The three line distances as they look: the gap between the lines of the little drawing, in a 24 × 20 box. */
const LINE_GAPS: Record<ReadingPrefs["lineSpacing"], number> = { compact: 4, default: 5.5, relaxed: 7.5 };

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rdr-set" role="group" aria-label={label}>
      <span>{label}</span>
      {children}
    </div>
  );
}

/**
 * How the text looks, for a thumb (Refresh board 55): size, page, font and lines, each change seen at once on the page behind the
 * sheet. Everything finer is one row further (`onMore`).
 */
export function TextSheet({ prefs, onMore }: { prefs: ReadingPrefs; onMore: () => void }) {
  const scale = FONT_SCALES.indexOf(prefs.fontScale);
  const page = prefs.pageTone === "sepia" ? "sepia" : readerMode();
  const pickPage = (id: ThemeMode | "sepia", control: Element) => {
    if (id !== "sepia") setReaderMode(id, control);
    writeReadingPrefs({ pageTone: id === "sepia" ? "sepia" : "site" });
  };
  const step = (delta: -1 | 1) => writeReadingPrefs({ fontScale: FONT_SCALES[scale + delta] });

  return (
    <div className="rdr-text">
      <div className="rdr-size" role="group" aria-label="Text size">
        <button type="button" aria-label="Smaller text" disabled={scale === 0} onClick={() => step(-1)}>
          <span style={{ fontSize: "16px" }}>A</span>
        </button>
        <span className="dots" role="status" aria-label={`Size ${scale + 1} of ${FONT_SCALES.length}`}>
          {FONT_SCALES.map((size, at) => (
            <i key={size} className={at === scale ? "on" : undefined} />
          ))}
        </span>
        <button type="button" aria-label="Larger text" disabled={scale === FONT_SCALES.length - 1} onClick={() => step(1)}>
          <span style={{ fontSize: "25px" }}>A</span>
        </button>
      </div>
      <Group label="Page">
        <div className="rdr-opts" style={pageColours()}>
          {PAGES.map(({ id, label }) => (
            <button key={id} type="button" className="pg" data-page={id} aria-pressed={page === id} onClick={(event) => pickPage(id, event.currentTarget)}>
              <b aria-hidden="true">Aa</b>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group label="Font">
        <div className="rdr-opts">
          {FONTS.map((font) => (
            <button key={font.id} type="button" aria-pressed={prefs.fontFamily === font.id} onClick={() => writeReadingPrefs({ fontFamily: font.id })}>
              <b aria-hidden="true" style={{ fontFamily: font.face, letterSpacing: font.tracking }}>
                Aa
              </b>
              <span>{font.label}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group label="Lines">
        <div className="rdr-opts" style={{ "--n": LINES.length } as CSSProperties}>
          {LINES.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={prefs.lineSpacing === id} onClick={() => writeReadingPrefs({ lineSpacing: id })}>
              <svg viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d={[-1, 0, 1].map((line) => `M3 ${10 + line * LINE_GAPS[id]}h${line === 1 ? 11 : 18}`).join("")} />
              </svg>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Group>
      <div className="k-sheet-menu">
        <button type="button" onClick={onMore}>
          <span>More reading settings</span>
          <svg className="go" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 3 5 5-5 5" />
          </svg>
        </button>
      </div>
    </div>
  );
}
