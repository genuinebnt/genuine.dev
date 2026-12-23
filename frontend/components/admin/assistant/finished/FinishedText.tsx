"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { markedHtml, pressable } from "../../../../lib/agent/finished/marks";
import type { Finished, Place } from "../../../../lib/agent/finished/read";
import { isApplied, isShown, type Session } from "../../../../lib/agent/finished/session";
import type { Renderer } from "../../../../lib/editor/renderWasm";
import { withheldMedia } from "../../../../lib/editor/withheldMedia";
import { activateRenderedDoc } from "../../../DocInteractive";

/** What the mark of a change says about it, as classes: what it is, whether it is kept or out, and whether it is the one below. */
function markClass(session: Session, id: string): string {
  const kind = session.items.find((item) => item.id === id)?.kind ?? "look";
  const keep = isApplied(session) ? isShown(session, id) : session.keep[id];
  return [kind, keep === true ? "keep" : keep === false ? "out" : "", session.selected === id ? "sel" : ""].filter(Boolean).join(" ");
}

const CONTROLS = "button, summary, input, select, textarea, [role=tab], [role=slider]";

/**
 * The post as it reads with the kept changes in it, drawn as the site draws it, with a mark at every change
 * (docs/redesign/ReadFinished.html). A press on a mark selects the change; links open beside the page, so reading never leaves it.
 */
export default function FinishedText({ finished, own, session, renderer, onSelect, onUnmarked }: { finished: Finished; /** The body as it is saved now. */ own: string; session: Session; renderer: Renderer; onSelect: (id: string) => void; /** The changes this page shows no mark for. */ onUnmarked: (ids: string[]) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const names = useMemo(() => new Map(session.items.map((item) => [item.id, item.name])), [session.items]);
  const comparing = session.view === "Changes";
  // What a change hides (where a link goes, a picture's description) is said in its card; two equal texts side by side say nothing.
  const both = session.items.filter((item) => comparing && !item.hidden && isShown(session, item.id)).map((item) => item.id).join("\n");
  const drawn = useMemo(() => {
    const beside = new Set(both.split("\n"));
    const marked = markedHtml(finished.body, finished.places, (markdown) => renderer.render(markdown).html, (id) => beside.has(id));
    return { ...marked, html: withheldMedia(marked.html, own) };
  }, [finished, both, renderer, own]);

  useLayoutEffect(() => {
    const root = body.current;
    if (!root) return;
    root.replaceChildren(pressable(drawn.html, finished.places, (id) => names.get(id) ?? "A change"));
    root.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((link) => {
      if (link.getAttribute("href")?.startsWith("#")) return;
      link.target = "_blank";
      link.rel = "noopener";
    });
    return activateRenderedDoc(root);
  }, [drawn, finished.places, names]);
  useEffect(() => onUnmarked(drawn.unmarked), [drawn, onUnmarked]);

  // The marks are not React's, so what they say is written on them after each answer instead of drawing the page again.
  useLayoutEffect(() => {
    body.current?.querySelectorAll<HTMLElement>("[data-change]").forEach((mark) => {
      const id = mark.dataset.change ?? "";
      mark.className = `rfn-ch${mark.classList.contains("rfn-blk") ? " rfn-blk" : ""} ${markClass(session, id)}`;
      if (mark.getAttribute("role") === "button") mark.setAttribute("aria-pressed", String(session.selected === id));
    });
  }, [session, drawn, names]);

  // The change the card is about is on screen too.
  useEffect(() => {
    const room = scroller.current;
    const mark = room?.querySelector(`[data-change="${CSS.escape(session.selected ?? "")}"]`);
    if (!room || !mark) return;
    const [at, view] = [mark.getBoundingClientRect(), room.getBoundingClientRect()];
    if (at.top < view.top + 8 || at.bottom > view.bottom - 8) room.scrollTop += at.top - view.top - view.height / 3;
  }, [session.selected]);

  const pressed = (event: { target: EventTarget }) => (event.target as Element).closest<HTMLElement>("[data-change]");
  const onClick = (event: MouseEvent) => {
    const mark = pressed(event);
    if (!mark) return;
    onSelect(mark.dataset.change ?? "");
    // A drawing's own controls still work inside its mark; anything else in one is a press on the change.
    if (!(event.target as Element).closest(CONTROLS)) event.preventDefault();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const mark = pressed(event);
    if (!mark || event.target !== mark || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onSelect(mark.dataset.change ?? "");
  };

  const field = (part: Place["part"], text: string): ReactNode => {
    const place = finished.places.find((one) => one.part === part);
    if (!place) return text;
    const id = place.change;
    const beside = comparing && isShown(session, id);
    return (
      <span className={`rfn-ch ${markClass(session, id)}`} data-change={id} role="button" tabIndex={0} aria-pressed={session.selected === id}>
        {beside && place.was && <del>{place.was}</del>}
        {beside && place.now ? <ins>{place.now}</ins> : text || "(nothing here)"}
      </span>
    );
  };
  const has = (part: Place["part"]) => finished.places.some((place) => place.part === part);

  return (
    <div ref={scroller} className={`rfn-doc${session.view === "Original" ? " plain" : ""}`} role="region" aria-label="The post" tabIndex={0} onClickCapture={onClick} onKeyDown={onKeyDown}>
      <h2 className="rfn-ttl">{field("title", finished.title)}</h2>
      {has("summary") && <p className="rfn-sum">{field("summary", finished.summary)}</p>}
      {has("tags") && <p className="rfn-sum">Tags: {field("tags", finished.tags.join(", "))}</p>}
      <div ref={body} className="px" />
    </div>
  );
}
