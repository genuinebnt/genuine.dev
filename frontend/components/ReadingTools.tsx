"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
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
import { ArticleMenu } from "./post/ArticleMenu";
import { ContentsLeft, ContentsOutline, type SeriesPlace } from "./post/ContentsOutline";
import { ExportHighlights, HighlightsPanel } from "./post/HighlightsPanel";
import { ZenMode } from "./post/ZenMode";
import { CompanionPanel } from "./companion/CompanionPanel";
import { ListenPanel } from "./post/ListenPanel";
import { PanelBack } from "./post/PanelBack";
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
import { MENU_ICONS } from "./ui/menuIcons";
import { useCopied } from "./ui/useCopied";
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
  className = "k-seg",
}: {
  options: { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <span className={className} role="group" aria-label={label}>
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
function Steps(props: { label: string; value: (typeof SPACING_STEPS)[number]; onPick: (id: (typeof SPACING_STEPS)[number]) => void }) {
  return <Seg className="rdl-gl" options={SPACING_OPTIONS} {...props} />;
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
function ReadingSettings({ prefs, position, finer = false, back, className = "rdl-panel" }: { prefs: ReadingPrefs; position?: PillPosition; finer?: boolean; back?: ReactNode; className?: string }) {
  const scale = FONT_SCALES.indexOf(prefs.fontScale);
  const zen = prefs.focusMode;
  // `site` shows as whichever mode the reader is already in.
  const page = prefs.zenPage === "site" ? (isLightTheme() ? "day" : "night") : prefs.zenPage;
  return (
    <div className={className} role="group" aria-label="Reading settings">
      {back}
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

/**
 * The reading pill: a button with three lines that opens a list of what an article can do (contents, listen, highlights, the
 * companion, the look of the text, copying and saving), each a panel in the list's place or done at once. It can be dragged anywhere in the window, moved with the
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
  // At most one of the pill's panels is open, the list itself among them. None until the reader asks: it never covers the prose uninvited.
  const [panel, setPanel] = useState<PanelName | null>(null);
  const phone = useReadingBar();
  const [outline, setOutline] = useState(false);
  // A panel opened from another one takes its place, with a way back to it.
  const [cameFrom, setCameFrom] = useState<PanelName | null>(null);
  // On a phone a panel is a sheet over the page; on a larger screen it is a popover beside the pill.
  const sheetView = outline ? "contents" : phone ? panel : null;
  const { copy, tell, said } = useCopied();
  const wrapRef = useRef<HTMLDivElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const placement = usePlacement(wrapRef, panel ?? "");
  const selection = useArticleSelection();
  const router = useRouter();
  const signedIn = useSignedIn();
  const assistantOn = useAssistantOn();
  // A reading page on a phone has no header button for the look, so its menu has it, unless the owner switched it off.
  const [appearance, setAppearance] = useState(false);
  const menuOpen = phone && panel === "menu";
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
        // The list or panel takes the focus with it, so its button has it back.
        if (wrapRef.current?.contains(document.activeElement)) fabRef.current?.focus();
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

  const copyMarkdown = async () => tell(await copyPostMarkdown(slug), "markdown");
  const markdownLabel = said("Copy as Markdown", { which: "markdown", done: "Markdown copied" });

  const linkLabel = said("Copy link", { which: "link", done: "Link copied" });
  const copyLink = () => void copy(window.location.href.split("#")[0], "link");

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
    ...(listen.supported ? [{ id: "listen", name: PANEL_TITLES.listen, note: readingMin ? `${readingMin} min` : undefined, icon: MENU_ICONS.listen, run: () => openFrom("menu", "listen") }] : []),
    { id: "highlights", name: PANEL_TITLES.highlights, note: String(highlights.length), icon: MENU_ICONS.highlight, run: () => openFrom("menu", "highlights") },
    { id: "companion", name: canAsk ? "Ask about this article" : PANEL_TITLES.companion, icon: MENU_ICONS.star, run: () => openFrom("menu", "companion") },
    { id: "search", name: "Search", icon: MENU_ICONS.search, run: () => leaveSheetFor(() => window.dispatchEvent(new Event("open-cmdk"))) },
    ...(appearance ? [{ id: "appearance", name: PANEL_TITLES.appearance, icon: MENU_ICONS.palette, run: () => openFrom("menu", "appearance") }] : []),
    ...(typeof navigator !== "undefined" && "share" in navigator ? [{ id: "share", name: "Share", icon: MENU_ICONS.share, run: share }] : []),
    { id: "link", name: linkLabel, icon: MENU_ICONS.link, run: copyLink },
    { id: "markdown", name: markdownLabel, icon: MENU_ICONS.markdown, run: () => void copyMarkdown() },
    { id: "epub", name: "Save as an EPUB book", icon: MENU_ICONS.book, file: epubFile },
    ...(signedIn
      ? [
          ...(assistantOn ? [{ id: "assistant", name: "Assistant", note: "only you", icon: MENU_ICONS.chat, run: () => leaveSheetFor(toggleDock) }] : []),
          { id: "edit", name: "Edit", note: "only you", icon: MENU_ICONS.edit, run: () => leaveSheetFor(() => router.push(`/admin/edit/${slug}`)) },
        ]
      : []),
  ];

  /** One of the pill's panels: `shell` is the popover's class beside the pill, or the plain one inside a phone's sheet. */
  const drawPanel = (name: PanelName, shell: "rdl-panel" | "rdl-tool") => {
    const position = shell === "rdl-panel" ? placement.position : undefined;
    const back = shell === "rdl-panel" && cameFrom === "menu" ? <PanelBack onBack={() => openFrom(name, "menu")} /> : undefined;
    switch (name) {
      case "menu":
        return <SheetMenu actions={actions} />;
      case "text":
        return <TextSheet prefs={prefs} onMore={() => openFrom("text", "settings")} />;
      case "settings":
        return <ReadingSettings prefs={prefs} position={position} finer={shell === "rdl-tool"} back={back} className={shell} />;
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
            back={back}
            className={shell}
          />
        );
      case "listen":
        return <ListenPanel listen={listen} back={back} className={shell} />;
      case "highlights":
        return (
          <HighlightsPanel
            slug={slug}
            back={back}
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
      {phone && listen.count > 0 && sheetView !== "listen" && <ListenBar listen={listen} onOpen={() => (setCameFrom(null), setPanel("listen"))} />}
      <ZenMode prefs={prefs} title={title} readingMin={readingMin} hasBar={!phone} onExit={leaveZen} />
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
        {!phone && panel === "menu" && (
          <ArticleMenu
            headings={headings}
            readingMin={readingMin}
            highlights={highlights.length}
            canListen={listen.supported}
            listening={listen.playing}
            canAsk={canAsk}
            focused={prefs.focusMode}
            epubFile={epubFile}
            linkLabel={linkLabel}
            markdownLabel={markdownLabel}
            onContents={() => (setPanel(null), setOutline(true))}
            from={cameFrom}
            onOpen={(name) => openFrom("menu", name)}
            onFocus={() => (setPanel(null), writeReadingPrefs({ focusMode: !prefs.focusMode }))}
            onCopyLink={copyLink}
            onCopyMarkdown={() => void copyMarkdown()}
            onPrint={() => (setPanel(null), window.print())}
            onClose={() => (setPanel(null), fabRef.current?.focus())}
          />
        )}
        {!phone && panel && panel !== "menu" && drawPanel(panel, "rdl-panel")}
        <button
          ref={fabRef}
          className={`rdl-fab${panel ? " open" : ""}`}
          type="button"
          aria-label="Reading tools. Drag, or use the arrow keys, to move it anywhere; Home puts it back."
          aria-haspopup="menu"
          aria-expanded={panel !== null}
          {...placement.handlers}
          onClick={() => {
            if (placement.consumeDragClick()) return;
            setCameFrom(null);
            setPanel(panel ? null : "menu");
          }}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5h10" />
            <path d="M3 8h10" />
            <path d="M3 11h10" />
          </svg>
        </button>
        <FestivalLayer />
      </div>
    </>
  );
}
