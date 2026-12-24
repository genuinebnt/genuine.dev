"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { FestivalLayer } from "../FestivalLayer";
import { adminGuestbook, adminList } from "../../lib/admin/client";
import { getNavSummary, getNavigation } from "../../lib/api";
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
  hasPhonePages,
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
import { currentPlace, type Place } from "../../lib/scrollMemory";
import { recordProgress, unfinished, useReadHistory, useReadSlugs } from "../../lib/readHistory";
import { isAssistantScreen } from "../../lib/agent/dock";
import { PHONE_QUERY, useReadingBar } from "../../lib/phone";
import { usePageFrame } from "../../lib/useReadingPosition";
import { whenStill } from "../../lib/whenStill";
import { useLightMode } from "../../lib/useLightMode";
import { sinceDay, useLastVisit } from "../../lib/lastVisit";
import { tonightsMoon } from "../../lib/moon";
import { toggleMode } from "../../lib/theme";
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
import { PageLine } from "../ui/ProgressLine";
import { PanelToggles } from "./PanelToggles";
import { ThemePicker } from "./ThemePicker";
import { crumbSteps } from "../../lib/breadcrumbs";
import IconButton from "../ui/IconButton";
import { bringIntoView } from "../ui/ScrollStrip";
import { KeyHint } from "../KeyHint";
import { useSiteChanges } from "../../hooks/useSiteChanges";
import { LogoMark } from "../ui/LogoMark";

/** The owner's alone, so a reader does not download it. */
const SpeedPill = dynamic(() => import("./SpeedPill"), { ssr: false });

/** The rightmost pill always means "the owner's admin", whoever is looking. */
const ADMIN_INITIALS = "Ad";

type Chip = { label: string; value: string; color: string };

/** The sun by day and tonight's own moon by night; the stylesheet picks, as the server does not know the reader's mode. */
function ModeIcon() {
  return (
    <>
      <svg className="when-light" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
      </svg>
      <svg className="when-dark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" opacity="0.35" />
        {/* The server draws it too, and its night can be the next one already. */}
        <path d={tonightsMoon()} suppressHydrationWarning />
      </svg>
    </>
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
      // A phone has the areas in the bottom bar. Asking for the size of tabs it does not show would lay out the whole page.
      if (window.matchMedia(PHONE_QUERY).matches) return;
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

/** How far the reader has got, stored when a scroll has ended. */
const reached = whenStill(({ slug, percent, place }: { slug: string; percent: number; place: Place }) => recordProgress(slug, percent, place));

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
  const lastVisit = useLastVisit();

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
  const furthest = useRef(0);
  usePageFrame(({ percent }) => (readable && percent > furthest.current ? currentPlace() : null), (place, { percent }) => {
    if (!readable || !place) return;
    furthest.current = percent;
    reached.later({ slug: readable, percent, place });
  }, pathname);
  // Before the next page looks up what has been read.
  useEffect(() => () => {
    reached.now();
    furthest.current = 0;
  }, [readable]);

  const ringsByArea = useMemo(() => (summary ? areaProgress(summary, read) : null), [summary, read]);
  const writing = useMemo(() => new Set(summary?.writing), [summary]);
  const started = unfinished(history).filter((s) => writing.has(s.slug)).length;
  // A page of no area (not found, offline, the site's status) sits under Home, whose tabs are parts of the home page itself.
  const outsideAreas = area === "home" && pathname !== "/";
  const tabs = outsideAreas ? [] : tabsFor(area, summary, { library: adminCounts?.collections ?? null, started, guestbookWaiting });
  const place = useHeaderPlace();
  // A page that picks its view itself (the wiki's Recently changed) names its tab; otherwise the URL decides.
  // Follow shows both of its parts at once, so neither of its tabs is the current one.
  const current = area === "follow" ? undefined : (tabs.find((tab) => tab.label === place?.tab) ?? activeTab(tabs, pathname));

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
          lastVisit === null
            ? { label: "new this week", value: String(summary.new_this_week), color: "var(--acc)" }
            : { label: `new since ${sinceDay(lastVisit)}`, value: String(summary.published.filter((at) => at * 1000 > lastVisit.since).length), color: "var(--acc)" },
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
  const paged = !reading && !inEditor && hasPhonePages(area) ? phoneTabsFor(area, pathname, summary) : null;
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
        <PageLine edge label="Page progress" />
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
                {signedIn && <SpeedPill />}
                <span className="hd-vsep" />
                <IconButton label="View the site" className="hd-site" href="/">
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M9.5 2.5h4v4M13.5 2.5 7 9M11.5 9.5v4h-9v-9h4" />
                  </svg>
                  <span>Site</span>
                </IconButton>
                <IconButton label={modeTitle} hint="theme" className="hd-mode" onClick={(event) => toggleMode(event.currentTarget)}>
                  <ModeIcon />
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
                {widgets.reading && readable && (
                  <IconButton label="Reading settings" onClick={() => window.dispatchEvent(new Event(OPEN_READING_SETTINGS_EVENT))}>
                    <span className="hd-aa">Aa</span>
                  </IconButton>
                )}
                <IconButton label={modeTitle} hint="theme" className="hd-mode" onClick={(event) => toggleMode(event.currentTarget)}>
                  <ModeIcon />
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
                  <Link className="hd-cta" href="/follow">
                    Follow
                    <small>
                      <span className="hd-by-email">email · </span>rss
                    </small>
                  </Link>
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
                    area in PUBLIC_AREAS
                      ? { label: areaLabel(area, navigation), href: PUBLIC_AREAS[area as PublicArea].href }
                      : area === "follow" || outsideAreas
                        ? { label: "Home", href: "/" }
                        : { label: areaLabel(area, navigation), href: "" },
                    place?.trail ?? [],
                    place?.here ?? current?.label ?? (area === "follow" ? areaLabel(area, navigation) : outsideAreas ? undefined : "Overview"),
                  ).map((step, i) => (
                    <Fragment key={i}>
                      {i > 0 && <i>/</i>}
                      {step.href === null ? <b aria-current="page">{step.label}</b> : step.href ? <Link href={step.href}>{step.label}</Link> : <span>{step.label}</span>}
                    </Fragment>
                  ))}
                </nav>
                {tabs.length > 0 && <SubTabs key={area} tabs={tabs} current={current} color={areaColor(area)} />}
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
        <FestivalLayer />
      </header>
      {showDock && <Dock areas={admin ? pills : [{ id: "home", label: "Home", href: "/", color: "var(--acc)" }, ...pills]} current={area} admin={admin} />}
    </>
  );
}
