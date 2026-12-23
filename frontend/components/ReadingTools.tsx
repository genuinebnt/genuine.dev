"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FestivalLayer } from "./FestivalLayer";
import { getNavigation, type Heading, type PostNavItem } from "../lib/api";
import { useSignedIn } from "../lib/auth/useSignedIn";
import { OPEN_COMPANION_EVENT, OPEN_CONTENTS_EVENT, OPEN_READING_MENU_EVENT, OPEN_READING_SETTINGS_EVENT, parseNavigation } from "../lib/navigation";
import { useAssistantOn } from "../lib/agent/available";
import { toggleDock } from "../lib/agent/dock";
import { useCompanionReady } from "../hooks/useCompanionReady";
import { useHighlights } from "../lib/highlights";
import { jumpToHeading, jumpToHighlight, leaveSheetFor } from "../lib/jumpTo";
import { CODE_THEMES, FONT_SCALES, readReadingPrefs, SPACING_STEPS, writeReadingPrefs, type ReadingPrefs } from "../lib/siteExtras";
import { isLightTheme } from "../lib/theme";
import { useReadingBar } from "../lib/phone";
import { useReadingPace } from "../lib/useReadingPace";
import { useReadingPrefs } from "./post/useReadingPrefs";
import { AppearancePanel, SceneryGallery } from "./header/AppearancePanel";
import { ReadingPresets } from "./post/ReadingPresets";
import { ContentsLeft, ContentsOutline, type SeriesPlace } from "./post/ContentsOutline";
import { ExportHighlights, HighlightsPanel } from "./post/HighlightsPanel";
import { ZenMode } from "./post/ZenMode";
import { CompanionPanel } from "./companion/CompanionPanel";
import { ListenPanel } from "./post/ListenPanel";
import { FONTS, LINES } from "./post/readingOptions";
import { ListenBar } from "./reader/ListenBar";
import { PhoneReader } from "./reader/PhoneReader";
import { SheetMenu, type SheetAction } from "./ui/SheetMenu";
import { TextSheet } from "./reader/TextSheet";
import { useReadAloud } from "./post/useReadAloud";
import { useArticleSelection } from "./companion/useArticleSelection";
import { usePlacement, type PillPosition } from "./companion/usePlacement";
import { Slider } from "./ui/Slider";
import Sheet from "./ui/Sheet";
import { copyPostMarkdown } from "../lib/postMarkdown";
import { COPIED_MS } from "../lib/copyCheck";
import { onOutsidePress } from "../lib/outsidePress";

const WIDTHS: { id: ReadingPrefs["proseWidth"]; label: string }[] = [
  { id: "narrow", label: "Narrow" },
  { id: "standard", label: "Std" },
  { id: "wide", label: "Wide" },
];
const SPACING_LABELS: Record<(typeof SPACING_STEPS)[number], string> = { normal: "0", wide: "+", wider: "++" };
const SPACING_OPTIONS = SPACING_STEPS.map((id) => ({ id, label: SPACING_LABELS[id] }));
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
 * The Aa panel. Zen swaps Font and Lines for the page colour and its own switches (Zen board); the rest is shared.
 * `position` is left out in a phone's sheet, which has no pill to put back. `finer` leaves out what a phone's `TextSheet` has already.
 */
function ReadingSettings({ prefs, position, finer = false, className = "rdl-panel" }: { prefs: ReadingPrefs; position?: PillPosition; finer?: boolean; className?: string }) {
  const scale = FONT_SCALES.indexOf(prefs.fontScale);
  const zen = prefs.focusMode;
  // `site` shows as whichever mode the reader is already in.
  const page = prefs.zenPage === "site" ? (isLightTheme() ? "day" : "night") : prefs.zenPage;
  return (
    <div className={className} role="group" aria-label="Reading settings">
      <div className="k-lab">Reading</div>
      <ReadingPresets prefs={prefs} />
      {!finer && (
      <>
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
      </>
      )}
      {zen ? (
        <div className="rdl-row">
          <span className="k-lab">Page</span>
          <Seg label="Page" options={PAGES} value={page} onPick={(zenPage) => writeReadingPrefs({ zenPage })} />
        </div>
      ) : (
        <>
          {!finer && (
            <div className="rdl-row">
              <span className="k-lab">Page</span>
              <Seg label="Page colour" options={TONES} value={prefs.pageTone} onPick={(pageTone) => writeReadingPrefs({ pageTone })} />
            </div>
          )}
          <div className="rdl-font" data-tile="reading-fonts">
            {!finer && <FontCards value={prefs.fontFamily} onPick={(fontFamily) => writeReadingPrefs({ fontFamily })} />}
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
          {!finer && (
            <div className="rdl-row">
              <span className="k-lab">Lines</span>
              <Seg label="Lines" options={LINES} value={prefs.lineSpacing} onPick={(lineSpacing) => writeReadingPrefs({ lineSpacing })} />
            </div>
          )}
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
      {finer && (
        <Switch on={zen} onToggle={() => writeReadingPrefs({ focusMode: !zen })}>
          Focus reading
          <span className="k-cap">only the words</span>
        </Switch>
      )}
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
      {position && (
        <div className="rdl-row">
          <span className="k-lab">Place</span>
          <button type="button" className="k-btn xs rdl-reset" disabled={!position.moved} onClick={position.reset}>
            Reset position
          </button>
        </div>
      )}
    </div>
  );
}

function leaveZen() {
  writeReadingPrefs({ focusMode: false });
}

type PanelName = "settings" | "appearance" | "scenery" | "highlights" | "companion" | "listen" | "text" | "menu";

const PANEL_TITLES: Record<PanelName, string> = {
  settings: "Reading settings",
  appearance: "Theme and accent",
  scenery: "Scenery",
  highlights: "My highlights",
  companion: "Reading companion",
  listen: "Listen",
  text: "Text and page",
  menu: "This article",
};

/** The panels whose choices show on the page behind them, which their sheet therefore leaves in sight. */
const LOOK_PANELS: ReadonlySet<PanelName | "contents" | null> = new Set(["text", "settings", "appearance", "scenery"]);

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

/** An open book. */
const BOOK_ICON = "M8 4.5C6.8 3.4 5 3 2.5 3v9c2.5 0 4.3.4 5.5 1.5 1.2-1.1 3-1.5 5.5-1.5V3C11 3 9.2 3.4 8 4.5zM8 4.5v9";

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
  const phone = useReadingBar();
  const [outline, setOutline] = useState(false);
  // On a phone a panel opened from another one takes its place in the same sheet, with a way back to it.
  const [cameFrom, setCameFrom] = useState<PanelName | null>(null);
  // On a phone a panel is a sheet over the page; on a larger screen it is a popover beside the pill.
  const sheetView = outline ? "contents" : phone && open ? panel : null;
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const placement = usePlacement(wrapRef, `${open}:${panel}`);
  const selection = useArticleSelection();
  const router = useRouter();
  const signedIn = useSignedIn();
  const assistantOn = useAssistantOn();
  // A reading page on a phone has no header button for the look, so its menu has it, unless the owner switched it off.
  const [appearance, setAppearance] = useState(false);
  const menuOpen = panel === "menu";
  useEffect(() => {
    if (!menuOpen) return;
    getNavigation().then(
      (value) => setAppearance(parseNavigation(value).widgets.theme),
      () => setAppearance(true),
    );
  }, [menuOpen]);
  // Lives here, above the panel, so the voice keeps going when the panel is closed.
  const listen = useReadAloud();
  useReadingPace(slug, readingMin);

  useEffect(() => {
    const opens = (name: PanelName) => () => {
      setCameFrom(null);
      setOpen(true);
      setPanel(name);
    };
    const events: [string, () => void][] = [
      [OPEN_READING_SETTINGS_EVENT, opens(phone ? "text" : "settings")],
      [OPEN_READING_MENU_EVENT, opens("menu")],
      [OPEN_COMPANION_EVENT, opens("companion")],
    ];
    // A phone has the contents on the page to the left (`PhoneReader`).
    if (!phone) events.push([OPEN_CONTENTS_EVENT, () => setOutline(true)]);
    for (const [name, run] of events) window.addEventListener(name, run);
    return () => {
      for (const [name, run] of events) window.removeEventListener(name, run);
    };
  }, [phone]);

  // Esc closes what's open first, then leaves zen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // An open sheet has taken the key for itself.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (panel) {
        setPanel(null);
      } else if (readReadingPrefs().focusMode) {
        leaveZen();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel]);

  useEffect(() => {
    // The companion stays open while the reader selects text in the article, which is how they hand it a passage.
    if (!panel || phone || panel === "companion") return;
    return onOutsidePress((target) => wrapRef.current?.contains(target) ?? true, () => setPanel(null));
  }, [panel, phone]);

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

  const openFrom = (from: PanelName, name: PanelName) => {
    setCameFrom(from);
    setPanel(name);
  };
  const closeSheet = () => {
    setOutline(false);
    setPanel(null);
  };
  const highlights = useHighlights();
  const canAsk = useCompanionReady();
  const epubFile = `/api/posts/${encodeURIComponent(slug)}/epub`;
  const share = () => void navigator.share({ title, url: window.location.href.split("#")[0] }).catch(() => undefined); // A dismissed share sheet rejects.
  const actions: SheetAction[] = [
    ...(listen.supported ? [{ id: "listen", name: PANEL_TITLES.listen, note: readingMin ? `${readingMin} min` : undefined, icon: "M3 10V8a5 5 0 0 1 10 0v2M3 10h2v3H3zM11 10h2v3h-2z", run: () => openFrom("menu", "listen") }] : []),
    { id: "highlights", name: PANEL_TITLES.highlights, note: String(highlights.length), icon: "m9.5 3 3.5 3.5-5.5 5.5H4v-3.5zM3 14h10", run: () => openFrom("menu", "highlights") },
    { id: "companion", name: canAsk ? "Ask about this article" : PANEL_TITLES.companion, icon: "M8 2.5 9.4 6.6 13.5 8 9.4 9.4 8 13.5 6.6 9.4 2.5 8 6.6 6.6z", run: () => openFrom("menu", "companion") },
    ...(appearance ? [{ id: "appearance", name: PANEL_TITLES.appearance, icon: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 0v12M8 5h4.5M8 8h6M8 11h4.5", run: () => openFrom("menu", "appearance") }] : []),
    ...(typeof navigator !== "undefined" && "share" in navigator ? [{ id: "share", name: "Share", icon: "M8 10V2.5M5 5.2 8 2.3l3 2.9M3 8.5v5h10v-5", run: share }] : []),
    { id: "link", name: copied ? "Link copied" : "Copy link", icon: "M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1", run: () => void copyLink() },
    { id: "markdown", name: markdownLabel, icon: "M2.5 12V4l2.5 3 2.5-3v8M10.5 4v8M8.5 10l2 2 2-2", run: () => void copyMarkdown() },
    { id: "epub", name: "Save as an EPUB book", icon: BOOK_ICON, file: epubFile },
    ...(signedIn
      ? [
          ...(assistantOn ? [{ id: "assistant", name: "Assistant", note: "only you", icon: "M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z", run: () => leaveSheetFor(toggleDock) }] : []),
          { id: "edit", name: "Edit", note: "only you", icon: "M10.5 2.5 13.5 5.5 6 13H3v-3zM9 4l3 3", run: () => leaveSheetFor(() => router.push(`/admin/edit/${slug}`)) },
        ]
      : []),
  ];

  /** One of the pill's panels: `shell` is the popover's class beside the pill, or the plain one inside a phone's sheet. */
  const drawPanel = (name: PanelName, shell: "rdl-panel" | "rdl-tool") => {
    const position = shell === "rdl-panel" ? placement.position : undefined;
    switch (name) {
      case "menu":
        return <SheetMenu actions={actions} />;
      case "text":
        return <TextSheet prefs={prefs} onMore={() => openFrom("text", "settings")} />;
      case "settings":
        return <ReadingSettings prefs={prefs} position={position} finer={shell === "rdl-tool"} className={shell} />;
      case "appearance":
        return (
          <div className={shell}>
            <AppearancePanel onScenery={() => setPanel("scenery")} />
          </div>
        );
      case "scenery":
        return (
          <div className={shell}>
            <SceneryGallery />
          </div>
        );
      case "companion":
        return (
          <CompanionPanel
            slug={slug}
            title={title ?? slug}
            headings={headings}
            readingMin={readingMin}
            seriesNext={seriesNext}
            picked={selection.picked}
            onForgetPicked={selection.forget}
            position={position}
            onJump={shell === "rdl-tool" ? (id) => leaveSheetFor(() => jumpToHeading(id)) : undefined}
            className={shell}
          />
        );
      case "listen":
        return <ListenPanel listen={listen} className={shell} />;
      case "highlights":
        return (
          <HighlightsPanel
            slug={slug}
            className={shell}
            onPick={(id) => {
              if (shell === "rdl-tool") return leaveSheetFor(() => jumpToHighlight(id));
              jumpToHighlight(id);
              setPanel(null);
            }}
          />
        );
    }
  };

  return (
    <>
      <PhoneReader headings={headings} readingMin={readingMin} />
      {phone && listen.count > 0 && sheetView !== "listen" && <ListenBar listen={listen} onOpen={() => (setCameFrom(null), setOpen(true), setPanel("listen"))} />}
      <ZenMode prefs={prefs} title={title} readingMin={readingMin} onExit={leaveZen} />
      <Sheet
        open={sheetView !== null}
        onClose={closeSheet}
        view={sheetView ?? undefined}
        className={LOOK_PANELS.has(sheetView) ? "look-sheet" : undefined}
        title={sheetView === null || sheetView === "contents" ? "Contents" : PANEL_TITLES[sheetView]}
        onBack={sheetView === "scenery" ? () => setPanel("appearance") : cameFrom && sheetView !== "contents" ? () => (setPanel(cameFrom), setCameFrom(null)) : undefined}
        aside={
          sheetView === "contents" ? (
            <ContentsLeft headings={headings} readingMin={readingMin} />
          ) : sheetView === "highlights" ? (
            <ExportHighlights className="cmp-link" />
          ) : undefined
        }
      >
        {sheetView === "contents" ? (
          <ContentsOutline headings={headings} prefs={prefs} readingMin={readingMin} series={series} onClose={closeSheet} />
        ) : (
          sheetView && drawPanel(sheetView, "rdl-tool")
        )}
      </Sheet>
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
            <a className="rdl-b" href={epubFile} download aria-label="Download as an EPUB book">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={BOOK_ICON} />
              </svg>
              <span className="tl">EPUB</span>
            </a>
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
        {!phone && open && panel && drawPanel(panel, "rdl-panel")}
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
        <FestivalLayer />
      </div>
    </>
  );
}
