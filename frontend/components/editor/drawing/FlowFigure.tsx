"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { attachPlayers } from "../../../lib/diagramPlayer";
import type { FlowPart } from "../../../lib/editor/askFlow";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { shownStrip, tweenDrawing } from "../../../lib/editor/tweenDrawing";

const SVG = "http://www.w3.org/2000/svg";
/** How far a box can be missed by and still be hit. */
const REACH = 6;

/** Makes every box and arrow a button, with more room to hit than it has ink. */
function makeTappable(host: HTMLElement, parts: FlowPart[]) {
  const named = new Map(parts.map((part) => [part.id, part]));
  for (const drawn of host.querySelectorAll<SVGGElement>("[data-part]")) {
    const part = named.get(drawn.dataset.part ?? "");
    const shape = drawn.querySelector(part?.kind === "box" ? "rect" : "path");
    if (!part || !shape) continue;
    drawn.classList.add("fa-part");
    drawn.setAttribute("role", "button");
    drawn.setAttribute("tabindex", "0");
    drawn.setAttribute("aria-label", part.kind === "box" ? `${part.name}. Ask about this box` : `Arrow: ${part.name}. Ask about it`);
    if (part.kind === "box") {
      const halo = document.createElementNS(SVG, "rect");
      const size = (name: string) => Number(shape.getAttribute(name));
      for (const [name, value] of [["x", size("x") - REACH], ["y", size("y") - REACH], ["width", size("width") + 2 * REACH], ["height", size("height") + 2 * REACH], ["rx", 12]] as const) halo.setAttribute(name, String(value));
      halo.setAttribute("class", "fa-halo");
      drawn.append(halo);
    } else {
      const reach = document.createElementNS(SVG, "path");
      reach.setAttribute("d", shape.getAttribute("d") ?? "");
      reach.setAttribute("class", "fa-reach");
      drawn.append(reach);
    }
  }
  // The drawing's own role reads it out as one picture, which would hide the buttons in it.
  for (const svg of host.querySelectorAll("svg")) svg.setAttribute("role", "group");
}

/**
 * A `:::flow` as the site draws it, with each box and arrow to tap. When its Markdown changes the parts move to their new places;
 * `fresh` marks the ones a proposal added or changed.
 */
export function FlowFigure({ markdown, parts, picked, fresh, onPick }: { markdown: string; parts: FlowPart[]; picked: string | null; fresh: ReadonlySet<string | number>; onPick: (id: string, focus: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => loadedRenderer().render(markdown).html, [markdown]);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const was = shownStrip(root);
    root.innerHTML = html;
    makeTappable(root, parts);
    const detachPlayer = attachPlayers(root);
    const now = shownStrip(root);
    const stopTween = was && now ? tweenDrawing(was, now) : null;
    return () => {
      detachPlayer();
      stopTween?.();
    };
    // `parts` is read from the same Markdown as `html`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  useLayoutEffect(() => {
    for (const drawn of host.current?.querySelectorAll<SVGGElement>(".fa-part") ?? []) {
      const id = drawn.dataset.part ?? "";
      drawn.classList.toggle("on", id === picked);
      drawn.classList.toggle("fresh", fresh.has(id));
      drawn.setAttribute("aria-pressed", String(id === picked));
    }
    // A box round others cannot be asked about, but a new one is marked like the rest.
    for (const drawn of host.current?.querySelectorAll<SVGGElement>('[data-part^="box-"]') ?? []) drawn.classList.toggle("fresh", fresh.has(drawn.dataset.part ?? ""));
  }, [html, picked, fresh]);

  // Listened to on the element itself: the editor reads keys below React's own listeners, and would act on Enter first.
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const partAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<SVGGElement>(".fa-part")?.dataset.part : undefined);
    const onClick = (event: MouseEvent) => {
      const id = partAt(event.target);
      if (id) pick.current(id, matchMedia("(pointer: fine)").matches);
    };
    const onKey = (event: KeyboardEvent) => {
      const id = partAt(event.target);
      if (!id || event.metaKey || event.ctrlKey || event.altKey) return;
      event.stopPropagation();
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      pick.current(id, true);
    };
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    return () => {
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKey);
    };
  }, []);

  return <div ref={host} className="nv-render px live fa-figure" />;
}
