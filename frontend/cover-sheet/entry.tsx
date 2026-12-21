import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Cover } from "../components/home/Cover";
import DrawnCover from "../components/cover/DrawnCover";
import { COVER_LIBRARY, FAMILY_LABELS } from "../lib/cover/library";

/** HTML for every catalogue animation, grouped by family, for the contact sheet (`render.mjs`). */
export function sheetMarkup(seed: number, only?: string[]): string {
  const entries = COVER_LIBRARY.filter((entry) => !only || only.includes(entry.id));
  return entries
    .map((entry) => {
      const art = renderToStaticMarkup(createElement(DrawnCover, { spec: { motif: entry.id, seed } }));
      return `<figure data-family="${entry.family}"><div class="k-pc"><div class="cv" style="--c:var(--acc)">${art}</div></div><figcaption><b>${entry.id}</b><span>${FAMILY_LABELS[entry.family]} · ${entry.label}</span></figcaption></figure>`;
    })
    .join("");
}

/** One real card cover frame (`.k-pc .cv`: badge, read chip, caption) per catalogue animation, for `cards.mjs`. */
export function cardMarkup(seed: number, only?: string[]): string {
  const entries = COVER_LIBRARY.filter((entry) => !only || only.includes(entry.id));
  return entries
    .map((entry) => {
      const art = renderToStaticMarkup(createElement(DrawnCover, { spec: { motif: entry.id, seed }, caption: "caption → sample()" }));
      return `<article class="k-pc" data-id="${entry.id}"><div class="cv" style="--c:var(--acc)"><span class="bdg k-tp">Distributed</span>${art}</div></article>`;
    })
    .join("");
}

/** The topic animations (the quality reference) as card frames, for side-by-side review in `cards.mjs`. */
export function topicCardMarkup(): string {
  return ["rust", "dist", "sec", "db", "sys"]
    .map((cover) => `<article class="k-pc" data-id="topic-${cover}"><div class="cv" style="--c:var(--acc)"><span class="bdg k-tp">Topic</span>${renderToStaticMarkup(createElement(Cover, { cover: cover as never, caption: "caption → sample()" }))}</div></article>`)
    .join("");
}

/** One row per catalogue animation, each `frames` copies of it (`strips.mjs` freezes them at different moments). */
export function stripMarkup(seed: number, frames: number, only?: string[]): string {
  const entries = COVER_LIBRARY.filter((entry) => !only || only.includes(entry.id));
  return entries
    .map((entry) => {
      const art = renderToStaticMarkup(createElement(DrawnCover, { spec: { motif: entry.id, seed } }));
      const tiles = Array.from({ length: frames }, (_, frame) => `<article class="k-pc" data-frame="${frame}"><div class="cv" style="--c:var(--acc)">${art}</div></article>`).join("");
      return `<section class="group"><div class="name">${entry.id} · ${entry.label}</div><div class="strip">${tiles}</div></section>`;
    })
    .join("");
}
