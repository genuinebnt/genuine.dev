"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLayer } from "../hooks/useLayer";
import { useFocusTrap } from "./ui/useFocusTrap";
import type { Heading, PostNavItem } from "../lib/api";
import { OPEN_COMPANION_EVENT, OPEN_CONTENTS_EVENT, OPEN_READING_SETTINGS_EVENT } from "../lib/navigation";
import { minutesLeft, sectionStates } from "../lib/postOutline";
import { measureSectionWords, sectionMinutes } from "../lib/sectionTimes";
import { CODE_THEMES, FONT_SCALES, readReadingPrefs, SPACING_STEPS, writeReadingPrefs, type ReadingPrefs } from "../lib/siteExtras";
import { isLightTheme } from "../lib/theme";
import { usePhone } from "../lib/phone";
import { useReadingPace } from "../lib/useReadingPace";
import { useCurrentSection, useScrollProgress } from "../lib/useReadingPosition";
import { useReadingPrefs } from "./post/useReadingPrefs";
import { RailToggles } from "./post/PostFrame";
import { ReadingPresets } from "./post/ReadingPresets";
import { HighlightsPanel } from "./post/HighlightsPanel";
import { ZenMode } from "./post/ZenMode";
import { CompanionPanel } from "./companion/CompanionPanel";
import { ListenPanel } from "./post/ListenPanel";
import { useReadAloud } from "./post/useReadAloud";
import { useArticleSelection } from "./companion/useArticleSelection";
import { usePlacement } from "./companion/usePlacement";
import { Slider } from "./ui/Slider";
import { copyPostMarkdown } from "../lib/postMarkdown";
import { COPIED_MS } from "../lib/copyCheck";

const WIDTHS: { id: ReadingPrefs["proseWidth"]; label: string }[] = [
  { id: "narrow", label: "Narrow" },
  { id: "standard", label: "Std" },
  { id: "wide", label: "Wide" },
];
/** The face names are drawn in stand-in faces so opening Aa fetches nothing: Source Serif and Atkinson load only when picked (M345). */
const FONTS: { id: ReadingPrefs["fontFamily"]; label: string; face: string; caption: string; tracking?: string }[] = [
  { id: "sans", label: "Sans", face: "var(--sans)", caption: "Site font" },
  { id: "serif", label: "Serif", face: "Georgia, serif", caption: "Source Serif" },
  { id: "mono", label: "Mono", face: "var(--mono)", caption: "JetBrains" },
  { id: "clear", label: "Clear", face: "Verdana, sans-serif", caption: "Atkinson Hyperlegible", tracking: ".04em" },
];
const SPACING_LABELS: Record<(typeof SPACING_STEPS)[number], string> = { normal: "0", wide: "+", wider: "++" };
const SPACING_OPTIONS = SPACING_STEPS.map((id) => ({ id, label: SPACING_LABELS[id] }));
const LINES: { id: ReadingPrefs["lineSpacing"]; label: string }[] = [
  { id: "compact", label: "Tight" },
  { id: "default", label: "Normal" },
  { id: "relaxed", label: "Airy" },
];
const PARAGRAPHS: { id: ReadingPrefs["paragraphSpacing"]; label: string }[] = [
  { id: "tight", label: "Tight" },
  { id: "normal", label: "Normal" },
  { id: "airy", label: "Airy" },
];
const PAGES: { id: Exclude<ReadingPrefs["zenPage"], "site">; label: string }[] = [
  { id: "night", label: "Night" },
  { id: "paper", label: "Paper" },
  { id: "day", label: "Day" },
];
const TONES: { id: ReadingPrefs["pageTone"]; label: string }[] = [
  { id: "site", label: "Site" },
  { id: "sepia", label: "Sepia" },
];
const CODE_THEME_LABELS: Record<(typeof CODE_THEMES)[number], string> = { site: "Site", light: "Light", dark: "Dark", warm: "Warm" };
const CODE_THEME_OPTIONS = CODE_THEMES.map((id) => ({ id, label: CODE_THEME_LABELS[id] }));
const NOTES: { id: ReadingPrefs["notes"]; label: string }[] = [
  { id: "side", label: "Side" },
  { id: "hover", label: "Hover" },
  { id: "end", label: "End" },
];

function Seg<T extends string>({
  options,
  value,
  onPick,
  label,
}: {
  options: { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
  label: string;
}) {
  return (
    <span className="k-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={value === o.id ? "on" : ""}
          aria-pressed={value === o.id}
          onClick={() => onPick(o.id)}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

/** Four body faces as cards; the one in use says "current" where the others name their font (board 33, M345). */
function FontCards({ value, onPick }: { value: ReadingPrefs["fontFamily"]; onPick: (id: ReadingPrefs["fontFamily"]) => void }) {
  return (
    <div className="rdl-fonts" role="group" aria-label="Font">
      {FONTS.map((font) => (
        <button key={font.id} type="button" className={value === font.id ? "on" : ""} aria-pressed={value === font.id} onClick={() => onPick(font.id)}>
          <b style={{ fontFamily: font.face, letterSpacing: font.tracking }}>{font.label}</b>
          <span>{value === font.id ? "current" : font.caption}</span>
        </button>
      ))}
    </div>
  );
}

/** A small three-way switch: none, one step, two steps. */
function Steps({ label, value, onPick }: { label: string; value: (typeof SPACING_STEPS)[number]; onPick: (id: (typeof SPACING_STEPS)[number]) => void }) {
  return (
    <span className="rdl-gl" role="group" aria-label={label}>
      {SPACING_OPTIONS.map((o) => (
        <button key={o.id} type="button" className={value === o.id ? "on" : ""} aria-pressed={value === o.id} onClick={() => onPick(o.id)}>
          {o.label}
        </button>
      ))}
    </span>
  );
}

function Switch({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="k-switch rdl-lig" role="switch" aria-checked={on} onClick={onToggle}>
      <span className="k-track" />
      {children}
    </button>
  );
}

/**
 * The Aa panel. Zen swaps Font and Lines for the page colour and its own
 * switches (Zen board); the rest is shared.
 */
function ReadingSettings({ prefs, moved, onResetPosition }: { prefs: ReadingPrefs; moved: boolean; onResetPosition: () => void }) {
  const scale = FONT_SCALES.indexOf(prefs.fontScale);
  const zen = prefs.focusMode;
  // `site` shows as whichever mode the reader is already in.
  const page = prefs.zenPage === "site" ? (isLightTheme() ? "day" : "night") : prefs.zenPage;
  return (
    <div className="rdl-panel" role="group" aria-label="Reading settings">
      <div className="k-lab">Reading</div>
      <ReadingPresets prefs={prefs} />
      <div className="rdl-row">
        <span className="k-lab">Size</span>
        <Slider
          label="Text size"
          valueText={FONT_SCALES[scale]}
          min={0}
          max={FONT_SCALES.length - 1}
          value={scale}
          onChange={(next) => writeReadingPrefs({ fontScale: FONT_SCALES[next] })}
        />
      </div>
      <div className="rdl-row">
        <span className="k-lab">Width</span>
        <Seg
          label="Width"
          options={WIDTHS}
          value={prefs.proseWidth}
          onPick={(proseWidth) => writeReadingPrefs({ proseWidth })}
        />
      </div>
      <div className="rdl-row rdl-panels">
        <span className="k-lab">Panels</span>
        <RailToggles />
      </div>
      {zen ? (
        <div className="rdl-row">
          <span className="k-lab">Page</span>
          <Seg label="Page" options={PAGES} value={page} onPick={(zenPage) => writeReadingPrefs({ zenPage })} />
        </div>
      ) : (
        <>
          <div className="rdl-row">
            <span className="k-lab">Page</span>
            <Seg label="Page colour" options={TONES} value={prefs.pageTone} onPick={(pageTone) => writeReadingPrefs({ pageTone })} />
          </div>
          <div className="rdl-font" data-tile="reading-fonts">
            <FontCards value={prefs.fontFamily} onPick={(fontFamily) => writeReadingPrefs({ fontFamily })} />
            <div className="rdl-spacing">
              <span className="rdl-pair">
                <span className="k-lab">Letters</span>
                <Steps label="Letter spacing" value={prefs.letterSpacing} onPick={(letterSpacing) => writeReadingPrefs({ letterSpacing })} />
              </span>
              <span className="rdl-pair">
                <span className="k-lab">Words</span>
                <Steps label="Word spacing" value={prefs.wordSpacing} onPick={(wordSpacing) => writeReadingPrefs({ wordSpacing })} />
              </span>
            </div>
          </div>
          <div className="rdl-row">
            <span className="k-lab">Lines</span>
            <Seg label="Lines" options={LINES} value={prefs.lineSpacing} onPick={(lineSpacing) => writeReadingPrefs({ lineSpacing })} />
          </div>
          <div className="rdl-row">
            <span className="k-lab">Paragraphs</span>
            <Seg label="Paragraph spacing" options={PARAGRAPHS} value={prefs.paragraphSpacing} onPick={(paragraphSpacing) => writeReadingPrefs({ paragraphSpacing })} />
          </div>
        </>
      )}
      <div className="rdl-row">
        <span className="k-lab">Code</span>
        <Seg label="Code theme" options={CODE_THEME_OPTIONS} value={prefs.codeTheme} onPick={(codeTheme) => writeReadingPrefs({ codeTheme })} />
      </div>
      <div className="rdl-row">
        <span className="k-lab">Notes</span>
        <Seg label="Notes" options={NOTES} value={prefs.notes} onPick={(notes) => writeReadingPrefs({ notes })} />
      </div>
      {zen && (
        <Switch on={prefs.focusParagraph} onToggle={() => writeReadingPrefs({ focusParagraph: !prefs.focusParagraph })}>
          Focus paragraph
        </Switch>
      )}
      {!zen && (
        <Switch on={prefs.ambient} onToggle={() => writeReadingPrefs({ ambient: !prefs.ambient })}>
          Ambient
          <span className="k-cap">dim the page</span>
        </Switch>
      )}
      <Switch on={prefs.ligatures} onToggle={() => writeReadingPrefs({ ligatures: !prefs.ligatures })}>
        Ligatures
        <span className="k-cap">-&gt; →</span>
      </Switch>
      {zen && (
        <Switch on={prefs.hideImages} onToggle={() => writeReadingPrefs({ hideImages: !prefs.hideImages })}>
          Hide images
        </Switch>
      )}
      <div className="rdl-row">
        <span className="k-lab">Place</span>
        <button type="button" className="k-btn xs rdl-reset" disabled={!moved} onClick={onResetPosition}>
          Reset position
        </button>
      </div>
    </div>
  );
}

function leaveZen() {
  writeReadingPrefs({ focusMode: false });
}

const DEFAULT_SCALE = FONT_SCALES.indexOf("default");

function stepFontScale(delta: -1 | 1, from: number) {
  const next = Math.min(FONT_SCALES.length - 1, Math.max(0, from + delta));
  writeReadingPrefs({ fontScale: FONT_SCALES[next] });
}

type PanelName = "settings" | "highlights" | "companion" | "listen";

/** A tool row in the phone's contents sheet: it stands in for a button of the pill, which a phone does not draw. */
type SheetTool = { id: string; label: string; hint?: string; icon: string; run: () => void };

/**
 * The contents sheet (Refresh board 5): the outline with the sections read and the one the reader is in, then text
 * size and zen, and on a phone the pill's tools as 44px rows. It stands in for the contents rail where that rail
 * doesn't fit. The grab bar closes it, as do the scrim and Esc. Focus moves to the section the reader is in, stays
 * inside the sheet, and returns to whatever opened it.
 */
/** A post's place in its series, as the sheet and the stepper show it. */
export type SeriesPlace = { name: string; href: string; position: number; total: number };

function ContentsSheet({
  headings,
  prefs,
  readingMin,
  series,
  tools,
  onClose,
}: {
  headings: Heading[];
  prefs: ReadingPrefs;
  readingMin?: number;
  series?: SeriesPlace | null;
  tools: SheetTool[];
  onClose: () => void;
}) {
  const current = useCurrentSection(headings);
  const progress = useScrollProgress();
  const states = sectionStates(headings.length, current);
  const sheetRef = useRef<HTMLDivElement>(null);
  const focusing = useRef({ opener: null as HTMLElement | null, openedAt: 0 });
  useFocusTrap(sheetRef);
  useLayer(true, onClose);
  useEffect(() => {
    const state = focusing.current;
    state.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    state.openedAt = performance.now();
    return () => state.opener?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    // The section is measured a frame after the sheet opens, so focus follows it once; later scrolling behind the scrim never moves focus.
    if (performance.now() - focusing.current.openedAt > 300) return;
    const sheet = sheetRef.current;
    const row = sheet?.querySelector<HTMLElement>(".rdl-toc a[aria-current]") ?? sheet?.querySelector<HTMLElement>(".rdl-toc a");
    row?.focus({ preventScroll: true });
    // A long outline opens with the reader's own section in view.
    row?.scrollIntoView({ block: "center" });
  }, [current]);
  // Measured when the sheet opens, from the words each section has in the page.
  const minutes = useMemo(() => sectionMinutes(measureSectionWords(headings), readingMin ?? 0), [headings, readingMin]);
  const scale = FONT_SCALES.indexOf(prefs.fontScale);
  const sizes = [
    { label: "A−", on: scale < DEFAULT_SCALE, pick: () => stepFontScale(-1, scale), name: "Smaller text" },
    { label: "A", on: scale === DEFAULT_SCALE, pick: () => writeReadingPrefs({ fontScale: "default" }), name: "Default text size" },
    { label: "A+", on: scale > DEFAULT_SCALE, pick: () => stepFontScale(1, scale), name: "Larger text" },
  ];
  return (
    <>
      <div className="rdl-scrim" onClick={onClose} aria-hidden />
      <div className="rdl-sheet" role="dialog" aria-modal="true" aria-label="Contents" ref={sheetRef}>
        <button type="button" className="grab" aria-label="Close contents" onClick={onClose} />
        <header>
          <b>Contents</b>
          <span className="cap">{readingMin ? `${minutesLeft(readingMin, progress)} min left` : `${headings.length} ${headings.length === 1 ? "section" : "sections"}`}</span>
        </header>
        {series && (
          <Link className="rdl-series" href={series.href}>
            <b>{series.name}</b>
            <span className="rdl-series-at">
              Part {series.position} of {series.total}
            </span>
            <span className="rdl-step" aria-hidden="true">
              {Array.from({ length: series.total }, (_, i) => (
                <i key={i} className={i + 1 < series.position ? "d" : i + 1 === series.position ? "c" : undefined} />
              ))}
            </span>
          </Link>
        )}
        {headings.length > 0 && (
          <nav className="rdl-toc">
            {headings.map((h, i) => (
              <a
                key={h.id}
                href={`#${h.id}`}
                className={[h.level === 3 && "l3", states[i] !== "ahead" && states[i]].filter(Boolean).join(" ") || undefined}
                aria-current={states[i] === "on" ? "location" : undefined}
                onClick={onClose}
              >
                {h.text}
                {readingMin ? <small>{states[i] === "read" ? "✓" : `${minutes[i] ?? 1} min`}</small> : null}
              </a>
            ))}
          </nav>
        )}
        <div className="k-seg rdl-sheet-seg" role="group" aria-label="Text size and focus">
          {sizes.map((size) => (
            <button key={size.label} type="button" className={size.on ? "on" : ""} aria-pressed={size.on} aria-label={size.name} onClick={size.pick}>
              {size.label}
            </button>
          ))}
          <button
            type="button"
            className={prefs.focusMode ? "on" : ""}
            aria-pressed={prefs.focusMode}
            onClick={() => {
              writeReadingPrefs({ focusMode: !prefs.focusMode });
              onClose();
            }}
          >
            Focus
          </button>
        </div>
        <div className="rdl-tools" role="group" aria-label="Reading tools">
          {tools.map((tool) => (
            <button key={tool.id} type="button" onClick={() => tool.run()}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={tool.icon} />
              </svg>
              <span>{tool.label}</span>
              {tool.hint && <small>{tool.hint}</small>}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/** Sepia lives on this reading page only (`html[data-page-tone]`): it never follows the reader to another page. */
function usePageTone(tone: ReadingPrefs["pageTone"]) {
  useEffect(() => {
    if (tone === "site") return;
    const root = document.documentElement;
    root.dataset.pageTone = tone;
    return () => {
      delete root.dataset.pageTone;
    };
  }, [tone]);
}

/**
 * The reading pill (Post board): a button that opens a column of reading tools —
 * contents, copy link, print, zen, the reader's highlights — and the Aa
 * reading settings, and the companion panel. It can be dragged anywhere in the window, moved with the
 * arrow keys and put back with Home (see `usePlacement`). `title` and `readingMin` feed zen's bar.
 */
export function ReadingTools({
  slug,
  headings,
  title,
  readingMin,
  seriesNext,
  series,
}: {
  slug: string;
  headings: Heading[];
  title?: string;
  readingMin?: number;
  seriesNext?: PostNavItem | null;
  /** Where this post sits in its series: the sheet says so above the outline (M146). */
  series?: SeriesPlace | null;
}) {
  const prefs = useReadingPrefs();
  usePageTone(prefs.focusMode ? "site" : prefs.pageTone);
  // Closed until the reader opens it, on every screen: it never covers the prose uninvited.
  const [open, setOpen] = useState(false);
  // At most one of the pill's panels is open.
  const [panel, setPanel] = useState<PanelName | null>(null);
  const phone = usePhone();
  // On a phone a panel is a sheet over the page, so Back closes it; on a larger screen it is a popover.
  useLayer(phone && open && panel !== null, () => setPanel(null));
  const [outline, setOutline] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const placement = usePlacement(wrapRef, `${open}:${panel}`);
  const selection = useArticleSelection();
  // Lives here, above the panel, so the voice keeps going when the panel is closed.
  const listen = useReadAloud();
  useReadingPace(slug, readingMin);

  useEffect(() => {
    const openSettings = () => {
      setOpen(true);
      setPanel("settings");
    };
    window.addEventListener(OPEN_READING_SETTINGS_EVENT, openSettings);
    return () => window.removeEventListener(OPEN_READING_SETTINGS_EVENT, openSettings);
  }, []);

  useEffect(() => {
    const openCompanion = () => {
      setOpen(true);
      setPanel("companion");
    };
    window.addEventListener(OPEN_COMPANION_EVENT, openCompanion);
    return () => window.removeEventListener(OPEN_COMPANION_EVENT, openCompanion);
  }, []);

  // A post without headings still opens the sheet from the bar: its tools live there on a phone.
  useEffect(() => {
    const openContents = () => setOutline(true);
    window.addEventListener(OPEN_CONTENTS_EVENT, openContents);
    return () => window.removeEventListener(OPEN_CONTENTS_EVENT, openContents);
  }, []);

  // Esc closes what's open first, then leaves zen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (panel || outline) {
        setPanel(null);
        setOutline(false);
      } else if (readReadingPrefs().focusMode) {
        leaveZen();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel, outline]);

  useEffect(() => {
    // The companion stays open while the reader selects text in the article, which is how they hand it a passage.
    if (!panel || panel === "companion") return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setPanel(null);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [panel]);

  const [markdown, setMarkdown] = useState<"copied" | "failed" | null>(null);
  async function copyMarkdown() {
    setMarkdown((await copyPostMarkdown(slug)) ? "copied" : "failed");
    window.setTimeout(() => setMarkdown(null), COPIED_MS * 2);
  }
  const markdownLabel = markdown === "copied" ? "Markdown copied" : markdown === "failed" ? "Couldn't copy" : "Copy as Markdown";

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href.split("#")[0]);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  /** Opens one of the pill's panels from the phone sheet, where the pill itself is not drawn. */
  const openPanel = (name: PanelName) => {
    setOutline(false);
    setOpen(true);
    setPanel(name);
  };
  const sheetTools: SheetTool[] = [
    { id: "settings", label: "Reading settings", hint: "Aa", icon: "M2.5 12.5 6 3.5l3.5 9M3.8 9.5h4.4M10.5 12.5l2.2-5.5 2.2 5.5M11.2 10.8h3", run: () => openPanel("settings") },
    { id: "highlights", label: "My highlights", icon: "m9.5 3 3.5 3.5-5.5 5.5H4v-3.5zM3 14h10", run: () => openPanel("highlights") },
    ...(listen.supported ? [{ id: "listen", label: "Listen", icon: "M3 10V8a5 5 0 0 1 10 0v2M3 10h2v3H3zM11 10h2v3h-2z", run: () => openPanel("listen") }] : []),
    { id: "companion", label: "Reading companion", icon: "M8 2.5 9.4 6.6 13.5 8 9.4 9.4 8 13.5 6.6 9.4 2.5 8 6.6 6.6z", run: () => openPanel("companion") },
    { id: "link", label: copied ? "Link copied" : "Copy link", icon: "M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1", run: () => void copyLink() },
    { id: "markdown", label: markdownLabel, icon: "M2.5 12V4l2.5 3 2.5-3v8M10.5 4v8M8.5 10l2 2 2-2", run: () => void copyMarkdown() },
  ];

  return (
    <>
      <ZenMode prefs={prefs} title={title} readingMin={readingMin} onExit={leaveZen} />
      {outline && <ContentsSheet headings={headings} prefs={prefs} readingMin={readingMin} series={series} tools={sheetTools} onClose={() => setOutline(false)} />}
      {open && panel && <div className="rdl-scrim phone-only" onClick={() => setPanel(null)} aria-hidden />}
      <div className={`rdl${placement.dragging ? " dragging" : ""}`} ref={wrapRef}>
        {open && (
          <div className="rdl-bar">
            {headings.length > 0 && (
              <button className="rdl-b" type="button" aria-label="Contents" onClick={() => setOutline(true)}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M3 4h10M3 8h7M3 12h9" />
                </svg>
                <span className="tl">Contents</span>
              </button>
            )}
            <button className={`rdl-b${copied ? " on" : ""}`} type="button" aria-label="Copy link" onClick={copyLink}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1" />
              </svg>
              <span className="tl">{copied ? "Copied" : "Copy link"}</span>
            </button>
            <button className={`rdl-b${markdown === "copied" ? " on" : ""}`} type="button" aria-label="Copy as Markdown" onClick={() => void copyMarkdown()}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2.5 12V4l2.5 3 2.5-3v8M10.5 4v8M8.5 10l2 2 2-2" />
              </svg>
              <span className="tl">{markdownLabel}</span>
            </button>
            <button className="rdl-b" type="button" aria-label="Print" onClick={() => window.print()}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
                <path d="M4.5 6V2.5h7V6M4.5 11.5h-2v-5h11v5h-2M4.5 9.5h7v4h-7z" />
              </svg>
              <span className="tl">Print</span>
            </button>
            <button
              className={`rdl-b${prefs.focusMode ? " on" : ""}`}
              type="button"
              aria-label="Focus reading"
              aria-pressed={prefs.focusMode}
              onClick={() => writeReadingPrefs({ focusMode: !prefs.focusMode })}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <circle cx="8" cy="8" r="5.5" />
                <path d="M5.5 9.5c1.4 1.4 3.6 1.4 5 0" />
              </svg>
              <span className="tl">Focus · F</span>
            </button>
            <button
              className={`rdl-b${panel === "highlights" ? " on" : ""}`}
              type="button"
              aria-label="My highlights"
              aria-expanded={panel === "highlights"}
              onClick={() => setPanel((p) => (p === "highlights" ? null : "highlights"))}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9.5 3 3.5 3.5-5.5 5.5H4v-3.5zM3 14h10" />
              </svg>
              <span className="tl">Highlights · H</span>
            </button>
            {listen.supported && (
              <button
                className={`rdl-b${panel === "listen" || listen.playing ? " on" : ""}`}
                type="button"
                aria-label="Listen"
                aria-expanded={panel === "listen"}
                onClick={() => setPanel((p) => (p === "listen" ? null : "listen"))}
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 10V8a5 5 0 0 1 10 0v2M3 10h2v3H3zM11 10h2v3h-2z" />
                </svg>
                <span className="tl">Listen</span>
              </button>
            )}
            <button
              className={`rdl-b${panel === "companion" ? " on" : ""}`}
              type="button"
              aria-label="Reading companion"
              aria-expanded={panel === "companion"}
              onClick={() => setPanel((p) => (p === "companion" ? null : "companion"))}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 2.5 9.4 6.6 13.5 8 9.4 9.4 8 13.5 6.6 9.4 2.5 8 6.6 6.6z" />
              </svg>
              <span className="tl">Companion</span>
            </button>
            <span className="rdl-sep" />
            <button
              className={`rdl-b${panel === "settings" ? " on" : ""}`}
              type="button"
              aria-label="Reading settings"
              aria-expanded={panel === "settings"}
              onClick={() => setPanel((p) => (p === "settings" ? null : "settings"))}
            >
              Aa<span className="tl">Reading settings</span>
            </button>
          </div>
        )}
        {open && panel === "settings" && <ReadingSettings prefs={prefs} moved={placement.moved} onResetPosition={placement.reset} />}
        {open && panel === "companion" && (
          <CompanionPanel
            slug={slug}
            title={title ?? slug}
            headings={headings}
            readingMin={readingMin}
            seriesNext={seriesNext}
            picked={selection.picked}
            onForgetPicked={selection.forget}
            moved={placement.moved}
            onResetPosition={placement.reset}
          />
        )}
        {open && panel === "listen" && <ListenPanel listen={listen} />}
        {open && panel === "highlights" && <HighlightsPanel slug={slug} onPick={() => setPanel(null)} />}
        <button
          className={`rdl-fab${open ? " open" : ""}`}
          type="button"
          aria-label="Reading tools. Drag, or use the arrow keys, to move it anywhere; Home puts it back."
          aria-expanded={open}
          {...placement.handlers}
          onClick={() => {
            if (placement.consumeDragClick()) return;
            setOpen((o) => !o);
            setPanel(null);
          }}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5h10M3 8h10M3 11h6" />
          </svg>
        </button>
      </div>
    </>
  );
}
