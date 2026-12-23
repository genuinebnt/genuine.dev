"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { adminGuestbook, adminList } from "../../lib/admin/client";
import { API, getNavSummary, getNavigation } from "../../lib/api";
import { useSessionState } from "../../lib/auth/useSignedIn";
import {
  ADMIN_AREAS,
  OPEN_READING_SETTINGS_EVENT,
  PUBLIC_AREAS,
  activeTab,
  areaColor,
  areaForPath,
  areaLabel,
  areaProgress,
  defaultNavigation,
  editHref,
  isAdminPath,
  isEditorPath,
  isReadPage,
  parseNavigation,
  phoneTabsFor,
  readableSlug,
  tabsFor,
  type AdminArea,
  type HeaderArea,
  type HeaderTab,
  type NavSummary,
  type NavigationSettings,
  type PublicArea,
} from "../../lib/navigation";
import { collectionCounts, type Collection } from "../../lib/library";
import { useHeaderPlace } from "./HeaderPlace";
import { recordProgress, unfinished, useReadHistory, useReadSlugs } from "../../lib/readHistory";
import { isAssistantScreen } from "../../lib/agent/dock";
import { PHONE_QUERY, useReadingBar } from "../../lib/phone";
import { useScrollProgress, useScrollProgressLine } from "../../lib/useReadingPosition";
import { isLightTheme, toggleMode } from "../../lib/theme";
import { HeaderClock } from "./HeaderClock";
import { HeaderTimer } from "./HeaderTimer";
import Notifications from "./Notifications";
import AssistantButtons from "../admin/assistant/AssistantButtons";
import { AreaIcon } from "./AreaIcon";
import { AreaCount, Dock, type DockArea } from "./Dock";
import { PhoneTabs } from "./PhoneTabs";
import { YouSheet } from "./YouSheet";
import { ReaderBar } from "./ReaderBar";
import { useChromeAway } from "./useChromeAway";
import { useEdgeFade } from "../../hooks/useEdgeFade";
import { usePillDrag } from "../../hooks/usePillDrag";
import { LibraryBar } from "./LibraryBar";
import { PanelToggles } from "./PanelToggles";
import { ThemePicker } from "./ThemePicker";
import { crumbSteps } from "../../lib/breadcrumbs";
import IconButton from "../ui/IconButton";
import { bringIntoView } from "../ui/ScrollStrip";
import { KeyHint } from "../KeyHint";
import { useSiteChanges } from "../../hooks/useSiteChanges";
import { LogoMark } from "../ui/LogoMark";

/** How often the owner's header re-measures the API's round trip. */
const LATENCY_POLL_MS = 30_000;
/** The rightmost pill always means "the owner's admin", whoever is looking. */
const ADMIN_INITIALS = "Ad";

function useLightMode(): boolean {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const sync = () => setLight(isLightTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return light;
}

/** Round-trip time to the API, as the owner's browser sees it. */
function useApiLatency(enabled: boolean): number | null {
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const probe = async () => {
      const started = performance.now();
      try {
        await fetch(`${API}/healthz`, { cache: "no-store" });
        if (!cancelled) setMs(Math.round(performance.now() - started));
      } catch {
        if (!cancelled) setMs(null);
      }
    };
    void probe();
    const id = window.setInterval(probe, LATENCY_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [enabled]);
  return ms;
}

type Chip = { label: string; value: string; color: string };

function SunIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M13.5 9.6A6 6 0 0 1 6.4 2.5a6 6 0 1 0 7.1 7.1Z" />
    </svg>
  );
}

type AreaPill = DockArea;

/**
 * The header's area tabs (Header board): every area, Explore included, in one capsule. One tinted thumb slides to
 * the current tab, so moving between areas reads as one motion.
 */
function AreaTabs({ pills, current }: { pills: AreaPill[]; current: HeaderArea }) {
  const nav = useRef<HTMLElement>(null);
  usePillDrag(nav, "a");
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const measure = pills.map((pill) => `${pill.id}${pill.small}`).join();
  useLayoutEffect(() => {
    const place = () => {
      const box = nav.current;
      const on = box?.querySelector<HTMLElement>("a.on");
      if (!box || !on) return setThumb(null);
      const at = on.getBoundingClientRect();
      setThumb({ x: Math.round(at.left - box.getBoundingClientRect().left), w: Math.round(at.width) });
    };
    place();
    // Label widths change when the web font arrives and when the counts load.
    void document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [current, measure]);

  const color = pills.find((pill) => pill.id === current)?.color ?? "var(--acc)";
  return (
    <nav className="hd-areas pd-host" ref={nav} aria-label="Areas">
      {thumb && <span className="hd-thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w, "--tc": color } as CSSProperties} />}
      <span className="hd-ag">
        {pills.map((pill) => {
          const on = pill.id === current;
          return (
            <Link
              key={pill.id}
              className={on ? "on" : ""}
              href={pill.href}
              aria-current={on ? "page" : undefined}
              data-tip={pill.detail ? `${pill.label} · ${pill.detail}` : pill.label}
              style={{ "--c": pill.color } as CSSProperties}
            >
              <AreaIcon id={pill.id} />
              {pill.label}
              <AreaCount area={pill} />
            </Link>
          );
        })}
      </span>
    </nav>
  );
}

/** Tier two's tabs for the area the reader is in. */
function SubTabs({ tabs, current, color }: { tabs: HeaderTab[]; current: HeaderTab | undefined; color: string }) {
  const strip = useRef<HTMLDivElement>(null);
  // On a phone they scroll sideways, so there a sideways press is a scroll.
  usePillDrag(strip, "a", PHONE_QUERY);
  useEdgeFade(strip, "x");
  return (
    <div className="hd-tabs pd-host" ref={strip} style={{ "--c": color } as CSSProperties}>
      {tabs.map((tab) => {
        const on = tab === current;
        return (
          <Link key={tab.href + tab.label} className={on ? "on" : ""} href={tab.href} aria-current={on ? "page" : undefined}>
            {tab.label}
            {tab.count !== undefined && <span className={on ? "hd-n hot" : "hd-n"}>{tab.count}</span>}
          </Link>
        );
      })}
    </div>
  );
}

/** How far down the page the reader is, along the header's lower edge. */
function ReadingLine({ pathname, progress }: { pathname: string; progress: number }) {
  const line = useRef<HTMLDivElement>(null);
  useScrollProgressLine(line, pathname);
  return (
    <div className="hd-prog" ref={line} role="progressbar" aria-label="Reading progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
      <span className="hd-prog-fill" />
      <span className="hd-prog-tip" />
    </div>
  );
}

/**
 * The site header (docs/redesign Header board): fixed, two tiers, the same on every page.
 * Public pages show the reader's areas with read-progress rings; /admin shows the owner's. A visitor who opens an
 * owner address keeps the reader's header over the "for the owner" page.
 */
export default function Header() {
  const pathname = usePathname();
  const session = useSessionState();
  const signedIn = session === "signed-in";
  // While the session is still unknown the owner's header stays, so it does not flash the reader's on every admin load.
  const shutOut = isAdminPath(pathname) && session === "signed-out";
  const admin = isAdminPath(pathname) && !shutOut;
  const area = shutOut ? "home" : areaForPath(pathname);
  const light = useLightMode();
  const progress = useScrollProgress(pathname);
  const latency = useApiLatency(admin && signedIn);

  const [navigation, setNavigation] = useState<NavigationSettings>(defaultNavigation);
  const [summary, setSummary] = useState<NavSummary | null>(null);
  const read = useReadSlugs();
  const history = useReadHistory();
  const [guestbookWaiting, setGuestbookWaiting] = useState(0);
  const [adminCounts, setAdminCounts] = useState<{
    drafts: number;
    scheduled: number;
    collections: Record<Collection, number>;
  } | null>(null);

  const loadSite = useCallback(() => {
    getNavigation().then((value) => setNavigation(parseNavigation(value)), () => undefined);
    getNavSummary().then(setSummary, () => undefined);
  }, []);
  useEffect(loadSite, [loadSite]);

  const loadCounts = useCallback(() => {
    adminList().then((items) => {
      setAdminCounts({
        drafts: items.filter((item) => item.status === "draft").length,
        scheduled: items.filter((item) => item.status === "scheduled").length,
        collections: collectionCounts(items),
      });
    }, () => undefined);
    adminGuestbook().then((notes) => setGuestbookWaiting(notes.filter((note) => !note.approved).length), () => undefined);
  }, []);
  useEffect(() => {
    if (admin && signedIn) loadCounts();
  }, [admin, signedIn, pathname, loadCounts]);
  useSiteChanges(["documents", "series", "settings", "guestbook"], () => {
    loadSite();
    if (admin && signedIn) loadCounts();
  });


  // How far the reader gets is remembered; finishing marks it read and counts it in its area's tab.
  const readable = readableSlug(pathname);
  useEffect(() => {
    if (readable) recordProgress(readable, progress);
  }, [readable, progress]);

  const ringsByArea = useMemo(() => (summary ? areaProgress(summary, read) : null), [summary, read]);
  const writing = useMemo(() => new Set(summary?.writing), [summary]);
  const started = unfinished(history).filter((s) => writing.has(s.slug)).length;
  const tabs = tabsFor(area, summary, { library: adminCounts?.collections ?? null, started, guestbookWaiting });
  const place = useHeaderPlace();
  // A page that picks its view itself (the wiki's Recently changed) names its tab; otherwise the URL decides.
  const current = tabs.find((tab) => tab.label === place?.tab) ?? activeTab(tabs, pathname);

  // On a phone tier two scrolls sideways; keep the current tab in view. Counts arrive after the first paint and the
  // mono font swaps in later, and both widen the tabs, so the tab is revealed again once each has landed.
  const tabsSignature = tabs.map((tab) => `${tab.label}:${tab.count ?? ""}`).join("|");
  useEffect(() => {
    if (!window.matchMedia(PHONE_QUERY).matches) return;
    let stale = false;
    const reveal = () => {
      const on = document.querySelector<HTMLElement>(".hd-t2 :is(.hd-tabs, .hd-lib-row) a.on");
      const strip = on?.closest<HTMLElement>(".hd-tabs, .hd-lib-row");
      if (!stale && on && strip) bringIntoView(strip, on, false);
    };
    reveal();
    void document.fonts.ready.then(reveal);
    return () => {
      stale = true;
    };
  }, [current?.href, tabsSignature]);

  const pills: AreaPill[] = admin
    ? (Object.keys(ADMIN_AREAS) as AdminArea[]).map((id) => ({
        id,
        label: ADMIN_AREAS[id].label,
        href: ADMIN_AREAS[id].href,
        color: ADMIN_AREAS[id].color,
        small: "",
        detail: "",
      }))
    : navigation.areas
        .filter((setting) => setting.enabled)
        .map((setting) => {
          const progress = ringsByArea?.[setting.area];
          return {
            id: setting.area,
            label: areaLabel(setting.area, navigation),
            href: PUBLIC_AREAS[setting.area].href,
            color: PUBLIC_AREAS[setting.area].color,
            small: progress?.small ?? "",
            detail: progress?.detail ?? "",
          };
        });

  const counted: Chip[] = admin
    ? adminCounts
      ? [
          { label: "scheduled", value: String(adminCounts.scheduled), color: "var(--vio)" },
          { label: "drafts", value: String(adminCounts.drafts), color: "var(--warn)" },
        ]
      : []
    : summary && ringsByArea
      ? [
          { label: "new this week", value: String(summary.new_this_week), color: "var(--acc)" },
        ]
      : [];
  // A counter at zero says nothing, so it is not drawn.
  const chips = counted.filter((chip) => chip.value !== "0");

  // A phone reads a page without the areas in the way: the reading bar replaces tier one, and the
  // dock (the areas, under the thumb) gives way to the reading pill. The editor has its own bars.
  const reading = readable !== null;
  // While a document is open its own row takes tier two's place (EditorRoom board).
  const inEditor = isEditorPath(pathname) && !shutOut;
  // A phone's article shows and hides its bars together (`PhoneReader`).
  const readingBar = useReadingBar();
  useChromeAway(!inEditor && !(reading && readingBar));
  const showDock = !reading && !inEditor;
  const backHref = area in PUBLIC_AREAS ? PUBLIC_AREAS[area as PublicArea].href : "/";
  // On a phone an area's tabs are pages one swipe apart, and they stay when the rest of the header leaves (`PhoneTabs`).
  const paged = !reading && !inEditor && area in PUBLIC_AREAS ? phoneTabsFor(area as PublicArea, pathname, summary) : null;
  // These go without a second row there: Home's tabs jump within the page, Settings has its own picker of every section, and the
  // Assistant's screens are none of the Library's tabs.
  const phoneTabs = !reading && !inEditor && area !== "home" && area !== "settings" && !isAssistantScreen(pathname) && (paged !== null || tabs.length > 1);
  // Neither has a second row of its own: the editor draws one with the document, and a shut-out visitor has nothing to move between.
  const oneTier = inEditor || shutOut;
  const headerClass = ["hdr", admin && "admin", reading && "reading", phoneTabs && "phone-tabs", paged && "paged", oneTier && "one-tier"].filter(Boolean).join(" ");

  const modeTitle = light ? "Light mode: switch to dark" : "Dark mode: switch to light";
  const edit = signedIn ? editHref(pathname) : null;
  const widgets = navigation.widgets;

  const skipToContent = (event: React.MouseEvent) => {
    event.preventDefault();
    const main = document.querySelector("main");
    if (!main) return;
    main.setAttribute("tabindex", "-1");
    main.focus();
    main.scrollIntoView();
  };

  return (
    <>
      <div className="hdr-spacer" aria-hidden="true" />
      <a className="k-skip" href="#main" onClick={skipToContent}>
        Skip to content
      </a>
      <header className={headerClass}>
        {isReadPage(pathname) && <ReadingLine pathname={pathname} progress={progress} />}
        <div className="hd-t1">
          <div className="hd-l">
            <Link className="k-logo" href={admin ? "/admin" : "/"} aria-label={admin ? "Admin home" : "genuine.dev home"}>
              <LogoMark />
              {admin && (
                <>
                  <b className="hd-word">genuine</b>
                  <span className="hd-scope">Admin</span>
                </>
              )}
            </Link>
            {area !== "home" && <b className="hd-title">{(admin && place?.here) || areaLabel(area, navigation)}</b>}
            <AreaTabs pills={pills} current={area} />
          </div>

          {widgets.search && (
            <button
              className="hd-srch"
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("open-cmdk"))}
              aria-label={`${admin ? "Search documents, settings, commands…" : "Search posts, series, wiki, code…"} ⌘K`}
              aria-keyshortcuts="Meta+K Control+K"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5 14 14" />
              </svg>
              <span>{admin ? "Search documents, settings, commands…" : "Search posts, series, wiki, code…"}</span>
              <KeyHint>⌘K</KeyHint>
            </button>
          )}

          <div className="hdr-r">
            {widgets.clock && <span className="hd-widget"><HeaderClock /></span>}
            {widgets.pomodoro && <span className="hd-widget"><HeaderTimer /></span>}

            {admin ? (
              <>
                {latency !== null && (
                  <span className="hd-chip hd-widget">
                    <span className="hd-dot ping" />
                    API <b>{latency} ms</b>
                  </span>
                )}
                <span className="hd-vsep" />
                <IconButton label="View the site" className="hd-site" href="/">
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M9.5 2.5h4v4M13.5 2.5 7 9M11.5 9.5v4h-9v-9h4" />
                  </svg>
                  <span>Site</span>
                </IconButton>
                <IconButton label={modeTitle} hint="theme" className="hd-mode" onClick={toggleMode}>
                  {light ? <SunIcon /> : <MoonIcon />}
                </IconButton>
                {signedIn && <Notifications />}
                {signedIn && <AssistantButtons />}
                <Link className="hd-cta go" href="/admin/new">
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="M8 3v10M3 8h10" />
                  </svg>
                  New<span className="hd-long"> post</span>
                  <small>N</small>
                </Link>
                <span className="k-av" role="img" data-initials={ADMIN_INITIALS} data-tip="Signed in as admin" aria-label="Signed in as admin" />
              </>
            ) : (
              <>
                <IconButton label="RSS and JSON feeds" className="hd-widget" href="/feeds">
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <path d="M3 3.5a9.5 9.5 0 0 1 9.5 9.5M3 7.5A5.5 5.5 0 0 1 8.5 13" />
                    <circle cx="3.6" cy="12.4" r="1" fill="currentColor" />
                  </svg>
                </IconButton>
                {widgets.reading && readable && (
                  <IconButton label="Reading settings" onClick={() => window.dispatchEvent(new Event(OPEN_READING_SETTINGS_EVENT))}>
                    <span className="hd-aa">Aa</span>
                  </IconButton>
                )}
                <IconButton label={modeTitle} hint="theme" className="hd-mode" onClick={toggleMode}>
                  {light ? <SunIcon /> : <MoonIcon />}
                </IconButton>
                {widgets.theme && <ThemePicker />}
                {signedIn ? (
                  <>
                    <span className="hd-vsep" />
                    {edit && (
                      <IconButton label="Edit this page" hint="edit" href={edit}>
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M10.5 2.5 13.5 5.5 6 13H3v-3z" />
                          <path d="M9 4l3 3" />
                        </svg>
                      </IconButton>
                    )}
                    <AssistantButtons tray={false} />
                  </>
                ) : (
                  <a className="hd-cta" href="#subscribe">
                    Subscribe<small>email · rss</small>
                  </a>
                )}
                <Link
                  className="k-av"
                  data-initials={ADMIN_INITIALS}
                  href={signedIn ? "/admin" : "/admin/login"}
                  data-tip={signedIn ? "Admin: Library, Analytics, Settings" : "Admin sign in"}
                  aria-label={signedIn ? "Open admin" : "Admin sign in"}
                />
                <YouSheet initials={ADMIN_INITIALS} signedIn={signedIn} edit={edit} widgets={widgets} />
              </>
            )}
          </div>
        </div>

        {reading && (
          <ReaderBar
            crumbs={[...(area in PUBLIC_AREAS ? [{ label: areaLabel(area, navigation), href: backHref }] : []), ...(place?.trail ?? []).slice(0, 1)]}
            backHref={backHref}
            saves={area === "writing" ? readable : null}
          />
        )}

        {!oneTier && (
          <div className={`hd-t2${area === "library" ? " lib" : ""}`}>
            {area === "library" ? (
              <LibraryBar tabs={tabs} current={current} />
            ) : (
              <>
                <nav className="hd-crumb" aria-label="Breadcrumb">
                  {crumbSteps(
                    area in PUBLIC_AREAS ? { label: areaLabel(area, navigation), href: PUBLIC_AREAS[area as PublicArea].href } : { label: areaLabel(area, navigation), href: "" },
                    place?.trail ?? [],
                    place?.here ?? current?.label ?? "Overview",
                  ).map((step, i) => (
                    <Fragment key={i}>
                      {i > 0 && <i>/</i>}
                      {step.href === null ? <b aria-current="page">{step.label}</b> : step.href ? <Link href={step.href}>{step.label}</Link> : <span>{step.label}</span>}
                    </Fragment>
                  ))}
                </nav>
                <SubTabs key={area} tabs={tabs} current={current} color={areaColor(area)} />
                {paged && <PhoneTabs key={`${area}-phone`} tabs={paged.tabs} current={paged.current} color={areaColor(area)} />}
                <span className="hd-sp" />
                <div className="hd-chips">
                  {chips.map((chip) => (
                    <span key={chip.label} className="hd-chip" style={{ "--c": chip.color } as CSSProperties}>
                      <span className="hd-dot" />
                      {chip.label} <b>{chip.value}</b>
                    </span>
                  ))}
                </div>
              </>
            )}
            <PanelToggles />
          </div>
        )}
      </header>
      {showDock && <Dock areas={admin ? pills : [{ id: "home", label: "Home", href: "/", color: "var(--acc)" }, ...pills]} current={area} admin={admin} />}
    </>
  );
}
