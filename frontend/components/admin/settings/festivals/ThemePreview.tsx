"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useSideSwipe } from "../../../../hooks/useSideSwipe";
import { getNavSummary } from "../../../../lib/api";
import { twoDigits } from "../../../../lib/dates";
import { outfitName, partsOf, today, type Outfit } from "../../../../lib/festivals";
import { usePhone } from "../../../../lib/phone";
import type { Themes } from "../../../../lib/themeChoices";
import { frameAddress, frameName, type FrameAnswer, type FrameMessage } from "../../../../lib/themeFrame";
import { ModePicture } from "../../../appearance/ModePicture";
import IconButton from "../../../ui/IconButton";
import ScrollStrip from "../../../ui/ScrollStrip";
import { SCREENS, SCREEN_NAMES, screenOf, subjectsOf, type ScreenName } from "./screens";

/** The window a page is shown in: a computer's, or on a phone a phone's, near its real size. */
const ON_COMPUTER = { w: 1440, h: 900 };
const ON_PHONE = { w: 390, h: 560 };
/** What a page still does after it was scrolled or opened something: the drawings follow a moment later. */
const SETTLES_MS = 450;
/** A drag this far, or a flick this fast, turns to the next screen. */
const TURNS_AT = { px: 48, speed: 0.35 };

const isoDate = () => {
  const { year, month, day } = partsOf(today());
  return `${year}-${twoDigits(month)}-${twoDigits(day)}`;
};

const Arrow = ({ to }: { to: "back" | "on" }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={to === "back" ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} />
  </svg>
);

/**
 * A theme on the site's own pages, one screen at a time, as it is set right now and before that is saved. The arrows, the arrow keys, a
 * swipe or a screen's name bring the others.
 */
export function ThemePreview({ outfit, themes, screen, onScreen }: { outfit: Outfit; themes: Themes; screen: ScreenName; onScreen: (screen: ScreenName) => void }) {
  const phone = usePhone();
  const stage = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [subjects, setSubjects] = useState<ReturnType<typeof subjectsOf> | null>(null);
  /** The screen that can be seen. The next one is made behind it and takes its place once it is dressed. */
  const [ready, setReady] = useState<ScreenName | null>(null);

  useEffect(() => {
    void getNavSummary().then((site) => setSubjects(subjectsOf(site)), () => setSubjects(subjectsOf(null)));
  }, []);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const go = (by: number) => onScreen(SCREEN_NAMES[(SCREEN_NAMES.indexOf(screen) + by + SCREEN_NAMES.length) % SCREEN_NAMES.length]);
  useSideSwipe(() => stage.current, true, {
    start: () => undefined,
    move: () => undefined,
    end: (dx, speed) => {
      if (Math.abs(dx) > TURNS_AT.px || Math.abs(speed) > TURNS_AT.speed) go(dx < 0 ? 1 : -1);
    },
  });
  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    go(by);
  };

  const view = phone ? ON_PHONE : ON_COMPUTER;
  const name = outfitName(outfit);
  const size = { "--view-w": `${view.w}px`, "--view-h": `${view.h}px`, "--view-scale": width / view.w } as CSSProperties;
  return (
    <div className="fst-show" role="group" aria-label={`${name} on the site`} onKeyDown={onKeyDown}>
      <div className="fst-stage" ref={stage} style={size}>
        {ready === null && !phone && <ModePicture name={`/festivals/${outfit}-home`} width={960} height={600} alt="" />}
        {subjects &&
          width > 0 &&
          [...new Set([ready ?? screen, screen])].map((each) => (
            <ThemeFrame
              key={`${each}-${phone}`}
              title={`${SCREENS[each].label}: ${name}`}
              address={frameAddress(screenOf(each).path(subjects), outfit, isoDate())}
              read={subjects.read}
              themes={themes}
              still={phone}
              isShown={each === ready}
              arrange={screenOf(each).arrange}
              onReady={() => setReady(each)}
            />
          ))}
      </div>
      <div className="fst-turn">
        <IconButton label="Previous screen" onClick={() => go(-1)}>
          <Arrow to="back" />
        </IconButton>
        <ScrollStrip label="Screens" selected={screen}>
          {SCREEN_NAMES.map((each) => (
            <button key={each} type="button" className={`k-chip${each === screen ? " on" : ""}`} aria-pressed={each === screen} onClick={() => onScreen(each)}>
              {SCREENS[each].label}
            </button>
          ))}
        </ScrollStrip>
        <IconButton label="Next screen" onClick={() => go(1)}>
          <Arrow to="on" />
        </IconButton>
      </div>
    </div>
  );
}

/** One page in the theme (`lib/themeFrame.ts`). It hears of every change of `themes`, and says so when it is ready to be looked at. */
function ThemeFrame({
  title,
  address,
  read,
  themes,
  still,
  isShown,
  arrange,
  onReady,
}: {
  title: string;
  address: string;
  read: readonly string[];
  themes: Themes;
  still: boolean;
  isShown: boolean;
  arrange?: (page: Window) => void;
  onReady: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [listens, setListens] = useState(false);
  const [dressed, setDressed] = useState(false);
  const name = useMemo(() => frameName(read), [read]);

  useEffect(() => {
    const onMessage = ({ origin, source, data }: MessageEvent<Partial<FrameAnswer> | null>) => {
      if (origin !== window.location.origin || source !== frame.current?.contentWindow) return;
      if (data?.type === "theme-frame-listens") setListens(true);
      if (data?.type === "theme-frame-dressed") setDressed(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  useEffect(() => {
    const message: FrameMessage = { type: "theme-frame-set", themes, still };
    if (listens) frame.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [listens, themes, still]);

  const settle = useRef(onReady);
  useEffect(() => void (settle.current = onReady));
  useEffect(() => {
    const page = frame.current?.contentWindow;
    if (!dressed || !page) return;
    arrange?.(page);
    const timer = window.setTimeout(() => settle.current(), arrange ? SETTLES_MS : 0);
    return () => window.clearTimeout(timer);
  }, [dressed, arrange]);

  return <iframe ref={frame} className={isShown ? "on" : ""} title={title} name={name} src={address} tabIndex={-1} aria-hidden={!isShown} />;
}
