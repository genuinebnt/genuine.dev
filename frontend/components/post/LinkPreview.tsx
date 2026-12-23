"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { IndexDocument } from "../../lib/api";
import { isNewPost } from "../../lib/home";
import type { CoverSpec } from "../../lib/cover/spec";
import { withoutBackticks } from "../../lib/inlineCode";
import { otherSite, previewTarget, publishedPages } from "../../lib/linkPreview";
import { placeLinkCard, type LinkCardPlace } from "../../lib/placement";
import { minutesLeft } from "../../lib/postOutline";
import { READ_PERCENT, readProgress } from "../../lib/readHistory";
import { topicColor } from "../../lib/topic";
import { whenIdle } from "../../lib/whenIdle";
import { CoverArt } from "../cover/CoverArt";

/** Long enough that a pointer which follows the words while someone reads opens nothing. */
const OPEN_DELAY_MS = 500;
/** How long a finger rests on a link before its card opens on a phone. */
const LONG_PRESS_MS = 450;
/** A link that moves further than this on the screen is being scrolled away; its own lift is less. */
const LEFT_PX = 4;
/** A finger that moves further than this is scrolling, not pressing. */
const PRESS_SLOP_PX = 8;
/** Time to cross the gap from the link into the card. */
const CLOSE_DELAY_MS = 160;

type Target = { page: IndexDocument } | { site: { host: string; page: string } };
type Shown = Target & { link: HTMLAnchorElement };

const NO_COVERS: Record<string, CoverSpec> = {};

/**
 * What a link leads to, or null when it has no card: a place on this page, a block that draws its own link, or another
 * site in the assistant's words, where a tip already shows the whole address with all that it carries.
 */
async function targetOf(link: HTMLAnchorElement): Promise<Target | null> {
  const { origin, pathname } = window.location;
  const site = otherSite(link.href, origin);
  if (site) return link.className || link.dataset.tip ? null : { site };
  const page = previewTarget(link.href, origin, await publishedPages());
  return page && page.href !== pathname ? { page } : null;
}

/** "12 min", "6 min left" once it is started, "Read" at its end; a post of the last days says that it is new. */
function timeWords(page: IndexDocument, percent: number): string {
  if (percent >= READ_PERCENT) return "Read";
  if (percent > 0) return `${minutesLeft(page.reading_min, percent)} min left`;
  return isNewPost(page.date, new Date()) ? `New · ${page.reading_min} min` : `${page.reading_min} min`;
}

/**
 * Link previews (Refresh board 55): resting on a link unfolds a card from it. A page of this site shows its
 * drawing (from `covers`, by path), title, summary and how much is left to read; another site shows its name and the
 * page's address, and asks it for nothing. Keyboard focus opens the card too; on a phone, press and hold. The card is
 * itself a link to the page.
 */
export function LinkPreview({ rootRef, covers = NO_COVERS }: { rootRef: RefObject<HTMLElement | null>; covers?: Record<string, CoverSpec> }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [place, setPlace] = useState<LinkCardPlace | null>(null);
  const cardRef = useRef<HTMLAnchorElement>(null);
  const openTimer = useRef(0);
  const closeTimer = useRef(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const touch = !window.matchMedia("(hover: hover)").matches;

    let rested: { link: HTMLAnchorElement; top: number } | null = null;
    let opening = false;
    // The link whose card is wanted now: the reader may leave it while the list of posts is still on its way.
    let wanted: HTMLAnchorElement | null = null;

    const cancel = () => {
      opening = false;
      wanted = null;
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    };
    // The list of posts comes while the reader still rests, so the first card is not later than the others.
    const askAhead = (link: HTMLAnchorElement) => {
      const { origin, pathname } = window.location;
      if (link.origin === origin && link.pathname !== pathname) void publishedPages();
    };
    const show = async (link: HTMLAnchorElement) => {
      wanted = link;
      const target = await targetOf(link);
      if (!target || !link.isConnected || wanted !== link) return false;
      // The card says it all; the browser's own tooltip would sit on top of it.
      link.removeAttribute("title");
      setPlace(null);
      setShown({ ...target, link });
      return true;
    };
    const open = (link: HTMLAnchorElement) => {
      cancel();
      askAhead(link);
      rested = { link, top: link.getBoundingClientRect().top };
      opening = true;
      openTimer.current = window.setTimeout(() => {
        opening = false;
        void show(link);
      }, OPEN_DELAY_MS);
    };
    const close = () => {
      cancel();
      closeTimer.current = window.setTimeout(() => setShown(null), CLOSE_DELAY_MS);
    };
    // A block above that grows is made up for by the browser, which is a scroll too, though nothing moved for the reader.
    const onScroll = () => {
      if (!rested || Math.abs(rested.link.getBoundingClientRect().top - rested.top) <= LEFT_PX) return;
      // Tab brings a far link into view with a scroll of its own: its card waits for the end of that.
      if (opening && rested.link.matches(":focus-visible")) open(rested.link);
      else close();
    };
    const linkOf = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;

    const onOver = (e: Event) => {
      const link = linkOf(e.target);
      if (link && root.contains(link)) open(link);
    };
    const onOut = (e: Event) => {
      if (linkOf(e.target)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      cancel();
      setShown(null);
    };

    // A phone has no hover: pressing and holding a link opens its card, and the tap that ends
    // the press must not also follow the link.
    let press: { link: HTMLAnchorElement; x: number; y: number } | null = null;
    let pressed: HTMLAnchorElement | null = null;
    const endPress = () => {
      window.clearTimeout(openTimer.current);
      press = null;
      wanted = null;
    };
    const onPressStart = (e: PointerEvent) => {
      pressed = null;
      const target = e.target as Element | null;
      const link = linkOf(target);
      if (!link || !root.contains(link)) {
        if (!target?.closest(".hc")) setShown(null);
        return;
      }
      press = { link, x: e.clientX, y: e.clientY };
      window.clearTimeout(openTimer.current);
      askAhead(link);
      openTimer.current = window.setTimeout(async () => {
        if (press?.link === link && (await show(link))) pressed = link;
      }, LONG_PRESS_MS);
    };
    const onPressMove = (e: PointerEvent) => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > PRESS_SLOP_PX) endPress();
    };
    const onClick = (e: MouseEvent) => {
      if (!pressed || !linkOf(e.target)) return;
      pressed = null;
      e.preventDefault();
    };
    const onMenu = (e: Event) => {
      if (press || pressed) e.preventDefault();
    };

    // Chrome holds back what a page loads while a finger is down, so on a phone the list is there before the press.
    const callOff = touch ? whenIdle(() => root.querySelectorAll<HTMLAnchorElement>("a[href]").forEach(askAhead)) : undefined;

    if (touch) {
      document.addEventListener("pointerdown", onPressStart);
      root.addEventListener("pointermove", onPressMove);
      root.addEventListener("pointerup", endPress);
      root.addEventListener("pointercancel", endPress);
      root.addEventListener("click", onClick, true);
      root.addEventListener("contextmenu", onMenu);
    } else {
      root.addEventListener("pointerover", onOver);
      root.addEventListener("pointerout", onOut);
      root.addEventListener("focusin", onOver);
      root.addEventListener("focusout", onOut);
      window.addEventListener("scroll", onScroll, { passive: true });
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancel();
      callOff?.();
      document.removeEventListener("pointerdown", onPressStart);
      root.removeEventListener("pointermove", onPressMove);
      root.removeEventListener("pointerup", endPress);
      root.removeEventListener("pointercancel", endPress);
      root.removeEventListener("click", onClick, true);
      root.removeEventListener("contextmenu", onMenu);
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerout", onOut);
      root.removeEventListener("focusin", onOver);
      root.removeEventListener("focusout", onOut);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
    };
  }, [rootRef]);

  // Placed once the card has its size, so a long summary can still flip above the link.
  useLayoutEffect(() => {
    const card = cardRef.current;
    const lines = shown ? [...shown.link.getClientRects()].filter((line) => line.width > 1) : [];
    if (!card || lines.length === 0) return;
    setPlace(
      placeLinkCard(lines, { width: card.offsetWidth, height: card.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }),
    );
  }, [shown]);

  // The button stays up while its card is open.
  useEffect(() => {
    if (!shown) return;
    shown.link.dataset.held = "";
    return () => {
      delete shown.link.dataset.held;
    };
  }, [shown]);

  if (!shown) return null;
  const position = {
    top: place?.top ?? 0,
    left: place?.left ?? 0,
    visibility: place ? "visible" : "hidden",
    "--from-start": `${place?.fromStart ?? 0}px`,
    "--from-end": `${place?.fromEnd ?? 0}px`,
  } as CSSProperties;
  const card = {
    ref: cardRef,
    "data-tile": "link-card",
    onPointerEnter: () => window.clearTimeout(closeTimer.current),
    onPointerLeave: () => setShown(null),
    // A link in the assistant's words opens beside the conversation, and so does its card.
    target: shown.link.target || undefined,
    onClick: () => setShown(null),
  };
  const className = `hc hc-link${place?.up ? " up" : ""}`;

  if ("site" in shown) {
    const { host, page } = shown.site;
    return createPortal(
      <a {...card} className={`${className} out`} href={shown.link.href} rel="noopener noreferrer" style={position}>
        <span className="hc-b">
          <b>{host}</b>
          <span className="hc-sum">{page || "Another site"}</span>
        </span>
      </a>,
      document.body,
    );
  }

  const { page } = shown;
  const cover = covers[page.href];
  const percent = readProgress(page.slug);
  return createPortal(
    <Link {...card} className={className} href={page.href} style={{ ...position, "--c": topicColor(page.topic ?? undefined), "--read": percent } as CSSProperties}>
      {cover && <CoverArt spec={cover} />}
      <span className="hc-b">
        <b>{page.title}</b>
        {page.summary && <span className="hc-sum">{withoutBackticks(page.summary)}</span>}
        <span className="hc-foot">
          {page.topic && (
            <>
              <i aria-hidden="true" />
              {page.topic}
            </>
          )}
          {percent > 0 && percent < READ_PERCENT && <span className="hc-bar" aria-hidden="true" />}
          <span>{timeWords(page, percent)}</span>
        </span>
      </span>
    </Link>,
    document.body,
  );
}
