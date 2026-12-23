"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { getDoc } from "../../lib/api";
import { placeCard } from "../../lib/placement";
import { definedEarlier, definitionsIn, type PartCode } from "../../lib/symbols";

const OPEN_DELAY_MS = 280;
const CLOSE_DELAY_MS = 160;
/** The names a highlighter marks in code: functions and types. */
const NAMES = ".cb .k-fn, .cb .k-ty";

/** The text of every code line in a part's rendered body. */
function codeLines(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return [...doc.querySelectorAll(".cb pre")].flatMap((pre) => [...pre.querySelectorAll(".ln .tx")].map((line) => line.textContent ?? ""));
}

// Earlier parts are fetched the first time a name is looked up, then kept for the visit.
const loaded = new Map<string, Promise<PartCode | null>>();
function loadPart(part: { slug: string; title: string; part: number }): Promise<PartCode | null> {
  let pending = loaded.get(part.slug);
  if (!pending) {
    pending = getDoc("posts", part.slug).then((doc) => (doc ? { ...part, definitions: definitionsIn(codeLines(doc.body_html)) } : null)).catch(() => null);
    loaded.set(part.slug, pending);
  }
  return pending;
}

export type EarlierPart = { slug: string; title: string; part: number };
type Shown = { name: string; found: NonNullable<ReturnType<typeof definedEarlier>>; anchor: HTMLElement };

/**
 * Code names across a series (board 29, M263): resting on (or, on a phone, tapping) a function or type in a code
 * block shows where an earlier part of the series defined it, with the first lines of the definition. A name no
 * earlier part defines shows nothing.
 */
export function SymbolPeeks({ rootRef, earlier }: { rootRef: RefObject<HTMLElement | null>; earlier: EarlierPart[] }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef(0);
  const closeTimer = useRef(0);
  const key = earlier.map((p) => p.slug).join(",");

  useEffect(() => {
    const root = rootRef.current;
    if (!root || earlier.length === 0) return;
    const touch = !window.matchMedia("(hover: hover)").matches;
    const cancel = () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    };
    const nameOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(NAMES) : null);
    const show = async (anchor: HTMLElement, toggle = false) => {
      const name = anchor.textContent?.trim() ?? "";
      if (!name) return;
      const parts = (await Promise.all(earlier.map(loadPart))).filter((p): p is PartCode => p !== null);
      const found = definedEarlier(name, parts);
      if (!found) return;
      setPlace(null);
      setShown((current) => (toggle && current?.anchor === anchor ? null : { name, found, anchor }));
    };
    const open = (anchor: HTMLElement) => {
      cancel();
      openTimer.current = window.setTimeout(() => void show(anchor), OPEN_DELAY_MS);
    };
    const close = () => {
      cancel();
      closeTimer.current = window.setTimeout(() => setShown(null), CLOSE_DELAY_MS);
    };
    const onOver = (e: Event) => {
      const anchor = nameOf(e.target);
      if (anchor) open(anchor);
    };
    const onOut = (e: Event) => {
      if (nameOf(e.target)) close();
    };
    const onTap = (e: MouseEvent) => {
      const anchor = nameOf(e.target);
      if (anchor) void show(anchor, true);
    };
    const onOutsideTap = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!nameOf(target) && !target?.closest(".hc")) setShown(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancel();
        setShown(null);
      }
    };
    if (touch) {
      root.addEventListener("click", onTap);
      document.addEventListener("pointerdown", onOutsideTap);
    } else {
      root.addEventListener("pointerover", onOver);
      root.addEventListener("pointerout", onOut);
      window.addEventListener("scroll", close, { passive: true });
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancel();
      root.removeEventListener("click", onTap);
      document.removeEventListener("pointerdown", onOutsideTap);
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerout", onOut);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
    };
    // `earlier` is a new array each render; its slugs are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootRef, key]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!shown || !card) return;
    setPlace(
      placeCard(
        shown.anchor.getBoundingClientRect(),
        { width: card.offsetWidth, height: card.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [shown]);

  if (!shown) return null;
  const { part, definition } = shown.found;
  return createPortal(
    <div
      ref={cardRef}
      className="hc hc-sym"
      data-tile="symbol-card"
      style={{ top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" }}
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={() => setShown(null)}
    >
      <span className="hc-k">
        Defined in part {part.part} · {part.title}
      </span>
      <pre className="hc-code">{definition.snippet}</pre>
      <Link className="hc-open" href={`/writing/${part.slug}`}>
        Open part {part.part} →
      </Link>
    </div>,
    document.body,
  );
}
