"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { attachPlayers, playerStep, showPlayerStep } from "../../../lib/diagramPlayer";
import { openTab } from "../../../lib/docTabs";
import { isPicture, tappableParts, type DrawnPart } from "../../../lib/editor/askKinds";
import type { NumberedPart } from "../../../lib/editor/askChanges";
import { blockBody } from "../../../lib/editor/askLines";
import { numberedDrawing } from "../../../lib/editor/askSvg";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { drawMermaid } from "../../../lib/mermaidBlocks";
import { motionIsReduced } from "../../../lib/motion";
import { attachToys } from "../../../lib/toy/frame";

/** What a tap would move or open rather than ask about: the figure stands still here, but for the steps of a sequence. */
const CONTROLS = "a, button:not(.tab, .pl *), [role='slider']";

/** Makes every part a button. One drawn in several places is one stop for the keyboard. */
function makeTappable(root: Element, parts: DrawnPart[]) {
  for (const control of root.querySelectorAll<HTMLElement>(CONTROLS)) control.tabIndex = -1;
  for (const { name, elements } of parts) {
    for (const element of elements) element.classList.add("fa-tap");
    const [first] = elements;
    if (first.matches(".tab")) continue;
    first.setAttribute("role", "button");
    first.setAttribute("tabindex", "0");
    first.setAttribute("aria-label", `${name}. Ask about it`);
  }
  // The figure's own role reads it out as one picture, which would hide the buttons in it.
  for (const svg of root.querySelectorAll("svg:not([aria-hidden])")) svg.setAttribute("role", "group");
}

/** How far a part can be missed by and still be hit: a bar for a small number is a line. */
const REACH = 16;

/** The part under a press, or the nearest one within reach of it. */
function partNear(parts: DrawnPart[], event: Event): DrawnPart | undefined {
  const { target } = event;
  if (!(target instanceof Element)) return undefined;
  const hit = parts.find(({ elements }) => elements.some((element) => element.contains(target)));
  if (hit || !(event instanceof MouseEvent) || target.closest("summary")) return hit;
  const away = (element: Element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return Math.hypot(Math.max(left - event.clientX, 0, event.clientX - right), Math.max(top - event.clientY, 0, event.clientY - bottom));
  };
  const [nearest] = parts.map((part) => ({ part, away: Math.min(...part.elements.map(away)) })).sort((a, b) => a.away - b.away);
  return nearest && nearest.away <= REACH ? nearest.part : undefined;
}

/** Brings `element` into sight sideways, in a drawing that is wider than its column. */
function scrollTo(element: Element) {
  const strip = element.closest(".fig-strip");
  if (!strip || strip.scrollWidth <= strip.clientWidth) return;
  const [box, room] = [element.getBoundingClientRect(), strip.getBoundingClientRect()];
  if (box.left < room.left || box.right > room.right) strip.scrollBy({ left: box.left + box.width / 2 - room.left - room.width / 2, behavior: motionIsReduced() ? "instant" : "smooth" });
}

/** Opens the tab `element` is or is in, when it is closed. */
function reveal(root: Element, element: Element) {
  const panels = [...root.querySelectorAll(".tab-panel")];
  const tab = element.matches(".tab") ? element : root.querySelectorAll(".tab")[panels.findIndex((panel) => panel.contains(element))];
  if (tab instanceof HTMLElement && !tab.classList.contains("active")) openTab(tab);
}

/**
 * Draws `html` for `host`, whose Mermaid diagrams take a moment: they are drawn out of sight, and `onReady` is called with the finished
 * figure in its place, also each time the page's colours redraw it.
 */
function drawInto(host: HTMLElement, html: string, onReady: (figure: HTMLElement) => void): () => void {
  const next = document.createElement("div");
  next.innerHTML = html;
  if (!next.firstChild) {
    next.className = "nv-render empty";
    next.textContent = "Renders nothing yet";
  }
  const charts = [...next.querySelectorAll<HTMLElement>("pre.mermaid")];
  if (charts.length === 0) {
    host.replaceChildren(next);
    onReady(next);
    return () => {};
  }
  next.className = "fa-next";
  host.append(next);
  const drawn = new MutationObserver(() => {
    if (charts.some((chart) => chart.dataset.processed !== "true")) return;
    if (next.className) {
      next.className = "";
      host.replaceChildren(next);
    }
    onReady(next);
  });
  for (const chart of charts) drawn.observe(chart, { childList: true, attributes: true, attributeFilter: ["data-processed"] });
  const stop = drawMermaid(next);
  return () => {
    stop();
    drawn.disconnect();
    if (next.className) next.remove();
  };
}

/** What an element says: a shape is its attributes, anything else what is in it. */
const saidBy = (element: Element) => (element instanceof SVGElement ? element.outerHTML : element.innerHTML).replace(/ data-ask-n="\d+"/g, "");

/** What each step of a sequence shows and says, less what a drawing gets from its place: the ids in it, and the role this figure gives its root. */
const stepsOf = (figure: Element) => {
  const lines = [...figure.querySelectorAll(".pl-line")];
  return [...figure.querySelectorAll(".pl-step")].map((step, at) => `${[...step.querySelectorAll("svg > *")].map(saidBy).join("")}${lines[at]?.textContent ?? ""}`.replace(/\bs\d+-[0-9a-f]{8}-/g, ""));
};

/** Opens a sequence at the first step that is not as it was in `before`, or where it stood: a change on a step out of sight is not seen. */
function openChangedStep(figure: Element, before: { steps: string[]; at: number }) {
  const player = figure.querySelector<HTMLElement>(".pl");
  if (!player) return;
  const steps = stepsOf(figure);
  const changed = before.steps.length === 0 ? -1 : steps.findIndex((step, at) => step !== before.steps[at]);
  showPlayerStep(player, changed < 0 ? before.at : changed);
}

/** What is on show: the source it was drawn from, its parts, and what each has in it. */
type Drawn = { markdown: string; parts: DrawnPart[]; inside: ReadonlyMap<string, string> };

/**
 * A block written as lines (a chart, a struct, sliders, Mermaid, a timeline, a matrix, tabs) or kept as its SVG, as the site draws it, with each part to tap.
 * `fresh` are the lines a proposal wrote, whose parts are marked. `onDrawn` gets the parts, or `null` when the block cannot be drawn;
 * the last version that could be stays on show.
 */
export function LinesFigure({ directive, markdown, picked, fresh, onDrawn, onPick }: {
  directive: string;
  markdown: string;
  picked: string | null;
  fresh: ReadonlySet<string | number>;
  onDrawn: (parts: NumberedPart[] | null) => void;
  onPick: (id: string, focus: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState<Drawn>({ markdown: "", parts: [], inside: new Map() });
  /** The block as it stands in the post: a proposal's line can hold parts it leaves as they were. */
  const [kept, setKept] = useState<Drawn>(drawn);
  if (fresh.size === 0 && kept !== drawn) setKept(drawn);
  const calls = useRef({ onDrawn, onPick });
  useEffect(() => {
    calls.current = { onDrawn, onPick };
  }, [onDrawn, onPick]);

  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    let stopped = false;
    let stop = () => {};
    const draw = () => {
      const player = root.querySelector<HTMLElement>(".pl");
      const before = { steps: stepsOf(root), at: player ? playerStep(player) : 0 };
      const open = [...root.querySelectorAll(".tab")].findIndex((tab) => tab.classList.contains("active"));
      stop = drawInto(root, loadedRenderer().render(isPicture(directive) ? numberedDrawing(markdown) : markdown).html, (figure) => {
        const tab = figure.querySelectorAll<HTMLElement>(".tab")[open];
        if (tab) openTab(tab);
        openChangedStep(figure, before);
        const parts = tappableParts(directive, figure, markdown);
        const inside = new Map(parts.map(({ id, elements }) => [id, elements.map(saidBy).join("")]));
        makeTappable(figure, parts);
        setDrawn({ markdown, parts, inside });
        calls.current.onDrawn(parts);
      });
    };
    if (directive !== "mermaid") draw();
    else
      void import("../../../lib/editor/rustTypes")
        .then(({ lintMermaid }) => lintMermaid(blockBody(markdown)))
        .then((lint) => {
          if (stopped) return;
          if (lint.ok) return draw();
          if (!root.firstChild) root.innerHTML = loadedRenderer().render(markdown).html;
          calls.current.onDrawn(null);
        });
    const detachPlayers = attachPlayers(root);
    const detachToys = attachToys(root);
    return () => {
      stopped = true;
      detachPlayers();
      detachToys();
      stop();
    };
  }, [directive, markdown]);

  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const isNew = ({ id, line, lines = [line] }: DrawnPart) => drawn.markdown === markdown && lines.some((at) => fresh.has(at)) && drawn.inside.get(id) !== kept.inside.get(id);
    for (const part of drawn.parts) {
      const { id, elements } = part;
      for (const element of elements) {
        element.classList.toggle("on", id === picked);
        element.classList.toggle("fresh", isNew(part));
      }
      if (!elements[0].matches(".tab")) elements[0].setAttribute("aria-pressed", String(id === picked));
    }
    // A sequence has no parts to tap, so what is new in it is marked shape by shape.
    for (const shape of root.querySelectorAll(".pl-step [data-ask-n]")) shape.classList.toggle("fresh", fresh.has(Number(shape.getAttribute("data-ask-n"))));
    const written = drawn.parts.filter(isNew);
    if (written.length > 0) {
      reveal(root, written[0].elements[0]);
      // Mermaid draws the words on arrows first and boxes last; a new box is what there is to see.
      scrollTo(written[written.length - 1].elements[0]);
    }
  }, [drawn, kept, markdown, picked, fresh]);

  // Listened to on the element itself, before anything in the figure: the editor reads keys below React's own listeners.
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const pick = (event: Event, focus: boolean) => {
      const part = partNear(drawn.parts, event);
      if (!part) return;
      event.preventDefault();
      event.stopPropagation();
      if (part.elements[0].matches(".tab")) reveal(root, part.elements[0]);
      calls.current.onPick(part.id, focus);
    };
    const onClick = (event: MouseEvent) => pick(event, matchMedia("(pointer: fine)").matches);
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !partNear(drawn.parts, event)) return;
      if (event.key === "Enter" || event.key === " ") pick(event, true);
      else event.stopPropagation();
    };
    root.addEventListener("click", onClick, true);
    root.addEventListener("keydown", onKey, true);
    return () => {
      root.removeEventListener("click", onClick, true);
      root.removeEventListener("keydown", onKey, true);
    };
  }, [drawn]);

  return <div ref={host} className="nv-render px live fa-figure fa-lines" />;
}
