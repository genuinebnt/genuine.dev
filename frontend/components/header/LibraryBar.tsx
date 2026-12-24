"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { dropdownKey } from "../ui/menuKeyboard";
import { useFloatingMenu } from "../ui/useFloatingMenu";
import type { HeaderTab, ToolIcon } from "../../lib/navigation";
import { PHONE_QUERY, usePhone } from "../../lib/phone";
import { useEdgeFade } from "../../hooks/useEdgeFade";
import { usePillDrag } from "../../hooks/usePillDrag";

const ICONS: Record<ToolIcon, string> = {
  calendar: "M2 6.5h12M5.5 1.5v3M10.5 1.5v3M4 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
  glossary: "M3 2.5h7.5a2 2 0 0 1 2 2v9H5a2 2 0 0 1-2-2zM5.5 6h4M5.5 8.5h3",
  guestbook: "M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z",
  authoring: "M10.5 2.5l3 3-7.5 7.5H3v-3z",
  extend: "M3 13V9h3v4M6.5 13V6h3v7M10 13V3h3v10",
  screens: "M2.5 3.5h11v7.5h-11zM6 13.5h4M8 11v2.5",
};

function ToolMark({ icon }: { icon: ToolIcon }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[icon]} />
    </svg>
  );
}

/**
 * The Library's bar under the header (board 29, M300 to M305, M319): six collections with their totals, a divider, then the
 * six tools. Nothing is ever cut off: what does not fit moves into a "More" menu, which shows only while something is folded into it. One tinted pill
 * slides to the current tab; the keys 1 to 6 jump between the collections.
 */
export function LibraryBar({ tabs, current }: { tabs: HeaderTab[]; current: HeaderTab | undefined }) {
  const router = useRouter();
  const row = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menu);
  const [folded, setFolded] = useState(0);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const [open, setOpen] = useState(false);

  usePillDrag(row, "[data-tab]", PHONE_QUERY);
  useEdgeFade(row, "x", usePhone());
  const collections = tabs.filter((tab) => !tab.tool);
  const firstTool = collections.length;
  const signature = tabs.map((tab) => `${tab.label}${tab.count ?? ""}${tab.waiting ?? ""}`).join();

  // Folded tabs stay in the row, invisible and clipped, so the next measurement still knows how wide they are.
  useLayoutEffect(() => {
    const box = row.current;
    if (!box) return;
    const measure = () => {
      const items = Array.from(box.querySelectorAll<HTMLElement>("[data-tab]"));
      const fits = (limit: number) => items.findIndex((item) => item.offsetLeft + item.offsetWidth > limit);
      const first = fits(box.clientWidth);
      // A phone keeps one row that scrolls sideways (M300) instead of a menu.
      const scrolls = window.matchMedia(PHONE_QUERY).matches;
      setFolded(first === -1 || scrolls ? 0 : items.length - first);
      const on = box.querySelector<HTMLElement>("[data-tab].on");
      setThumb(on && !on.classList.contains("ovf") ? { x: on.offsetLeft, w: on.offsetWidth } : null);
    };
    measure();
    void document.fonts?.ready.then(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [signature, current?.href]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < firstTool) router.push(collections[index].href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collections, firstTool, router]);

  const { placement } = useFloatingMenu({ open, triggerRef: moreButton, menuRef: menu, onClose: () => setOpen(false), minWidth: 214, measureKey: folded });
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [open]);
  const foldedTabs = tabs.slice(tabs.length - folded);

  return (
    <nav className="hd-lib" aria-label="Library" data-tile="library-bar">
      <div className="hd-lib-row pd-host" ref={row}>
        {thumb && <span className="hd-thumb hd-lib-thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w } as CSSProperties} />}
        {tabs.map((tab, index) => {
          const on = tab === current;
          const isFolded = index >= tabs.length - folded;
          return (
            <span key={tab.href} className="hd-lib-cell">
              {index === firstTool && <i className="hd-lib-dv" aria-hidden="true" />}
              <Link
                href={tab.href}
                data-tab
                className={`${on ? "on" : ""}${isFolded ? " ovf" : ""}`}
                aria-current={on ? "page" : undefined}
                tabIndex={isFolded ? -1 : undefined}
                aria-hidden={isFolded || undefined}
                data-tip={index < firstTool ? `${tab.label} · ${index + 1}` : tab.label}
              >
                {tab.tool && <ToolMark icon={tab.tool} />}
                {tab.label}
                {tab.count !== undefined && <em>{tab.count}</em>}
                {tab.waiting !== undefined && <em className="hot">{tab.waiting}</em>}
              </Link>
            </span>
          );
        })}
      </div>
      {foldedTabs.length > 0 && (
        <>
          <button ref={moreButton} type="button" className="hd-lib-more" aria-label="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            More ▾
          </button>
          {open &&
            createPortal(
              <div
                ref={menuLeave}
                role="menu"
                aria-label="More of the Library"
                className="k-menu hd-lib-menu"
                onKeyDown={(event) => dropdownKey(event, menu.current, () => setOpen(false))}
                style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, maxHeight: placement?.maxHeight, visibility: placement ? "visible" : "hidden" }}
              >
                {foldedTabs.map((tab) => (
                  <Link key={tab.href} role="menuitem" href={tab.href} className="k-mi" onClick={() => setOpen(false)}>
                    {tab.tool && <ToolMark icon={tab.tool} />}
                    <span>{tab.label}</span>
                    {tab.count !== undefined && <em>{tab.count}</em>}
                    {tab.waiting !== undefined && <em className="hot">{tab.waiting}</em>}
                  </Link>
                ))}
              </div>,
              document.body,
            )}
        </>
      )}
    </nav>
  );
}
