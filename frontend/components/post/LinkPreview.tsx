"use client";

import Link from "next/link";
import StatusLabel from "../ui/StatusLabel";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { IndexDocument } from "../../lib/api";
import { isNewPost } from "../../lib/home";
import { previewTarget, publishedPages } from "../../lib/linkPreview";
import { placeCard } from "../../lib/placement";
import { readProgress } from "../../lib/readHistory";
import { postStatus } from "../../lib/statusLabel";
import { topicColor } from "../../lib/topic";

/** Long enough that sweeping the pointer across a paragraph opens nothing. */
const OPEN_DELAY_MS = 280;
/** How long a finger rests on a link before its card opens on a phone. */
const LONG_PRESS_MS = 450;
/** A finger that moves further than this is scrolling, not pressing. */
const PRESS_SLOP_PX = 8;
/** Time to cross the gap from the link into the card. */
const CLOSE_DELAY_MS = 160;

type Shown = { doc: IndexDocument; link: HTMLAnchorElement };

/**
 * Link previews (board 24, M143): resting on a link to another page of the site — a link, a
 * wikilink — shows that page's card: a strip in its topic colour, title, and "RUST · 9 MIN" with
 * the status label (READ, IN PROGRESS, NEW). Keyboard focus opens it too; on a phone, press and
 * hold. The card is itself a link to the page.
 */
export function LinkPreview({ rootRef }: { rootRef: RefObject<HTMLElement | null> }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLAnchorElement>(null);
  const openTimer = useRef(0);
  const closeTimer = useRef(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const touch = !window.matchMedia("(hover: hover)").matches;

    const cancel = () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    };
    const show = async (link: HTMLAnchorElement) => {
      const doc = previewTarget(link.href, window.location.origin, await publishedPages());
      if (!doc || doc.href === window.location.pathname) return false;
      // The card says it all; the browser's own tooltip would sit on top of it.
      link.removeAttribute("title");
      setPlace(null);
      setShown({ doc, link });
      return true;
    };
    const open = (link: HTMLAnchorElement) => {
      cancel();
      openTimer.current = window.setTimeout(() => void show(link), OPEN_DELAY_MS);
    };
    const close = () => {
      cancel();
      closeTimer.current = window.setTimeout(() => setShown(null), CLOSE_DELAY_MS);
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
      window.addEventListener("scroll", close, { passive: true });
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancel();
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
      window.removeEventListener("scroll", close);
    };
  }, [rootRef]);

  // Placed once the card has its size, so a long summary can still flip above the link.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!shown || !card) return;
    setPlace(
      placeCard(
        shown.link.getBoundingClientRect(),
        { width: card.offsetWidth, height: card.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [shown]);

  if (!shown) return null;
  const { doc } = shown;
  const percent = readProgress(doc.slug);
  const status = postStatus(percent > 0 ? percent : null, isNewPost(doc.date, new Date()));

  return createPortal(
    <Link
      ref={cardRef}
      href={doc.href}
      className="hc"
      data-tile="link-card"
      style={{ "--c": topicColor(doc.topic ?? undefined), top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties}
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={() => setShown(null)}
    >
      <i className="hc-img" aria-hidden="true" />
      <b>{doc.title}</b>
      <span className="hc-meta">
        {[doc.topic, `${doc.reading_min} min`].filter(Boolean).join(" · ")}
        {status && (
          <>
            {" · "}
            <StatusLabel kind={status.kind} percent={status.percent} />
          </>
        )}
      </span>
    </Link>,
    document.body,
  );
}
