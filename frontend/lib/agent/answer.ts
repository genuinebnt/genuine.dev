/**
 * An assistant answer as the chat shows it: the model's Markdown rendered by the site's own renderer (the WebAssembly
 * build the editor uses), then made safe and highlighted here.
 *
 * The renderer passes raw HTML through, because the owner writes it on purpose in posts. Model text is not the owner's:
 * a page or a post the model read can carry instructions, so the answer is sanitized as if a stranger wrote it. Images,
 * media, frames, forms, styles and SVG references are dropped, because each can load a URL that carries what the model
 * read out of the site. Links stay, opening in a new tab so a click never leaves the chat.
 */

import DOMPurify from "dompurify";
import { highlightLines, languageFor } from "../codeProject/highlight";

const FORBID_TAGS = [
  "img", "picture", "source", "video", "audio", "track", "iframe", "frame", "object", "embed", "script", "style", "link",
  "meta", "base", "form", "input", "textarea", "select", "option", "use", "image", "feImage", "foreignObject", "animate",
  "set", "animateMotion", "animateTransform",
];

const FORBID_ATTR = ["style", "srcset", "action", "formaction", "xlink:href", "background", "poster", "ping"];

let purifier: ReturnType<typeof DOMPurify> | null = null;

// An instance of its own, so the link hook never reaches other users of DOMPurify on the page.
function answerPurifier(): ReturnType<typeof DOMPurify> {
  if (purifier) return purifier;
  purifier = DOMPurify();
  purifier.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName !== "A" || (node.getAttribute("href") ?? "").startsWith("#")) return;
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer nofollow");
  });
  return purifier;
}

/** Make rendered answer HTML safe to insert, with its code blocks highlighted. Returns `null` without a DOM. */
export function answerHtml(rendered: string): string | null {
  if (typeof window === "undefined" || !DOMPurify.isSupported) return null;
  const body = answerPurifier().sanitize(rendered, {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS,
    FORBID_ATTR,
    RETURN_DOM: true,
  });
  if (!body) return null;
  // A chat has no page to run code on, and a heading anchor would point at nothing.
  body.querySelectorAll("button[data-run], a.anchor").forEach((element) => element.remove());
  body.querySelectorAll("figure.cb").forEach((figure) => {
    figure.classList.remove("runnable");
    figure.classList.add("nolines");
    highlightFigure(figure);
  });
  return body.innerHTML;
}

function highlightFigure(figure: Element) {
  const code = figure.querySelector(".cb-cp[data-copy]")?.getAttribute("data-copy");
  if (code == null) return;
  const language = languageFor("", figure.querySelector(".cb-h .lang")?.textContent ?? "");
  if (!language) return;
  const lines = highlightLines(code, language);
  figure.querySelectorAll(".ln .tx").forEach((line, index) => {
    if (lines[index] !== undefined) line.innerHTML = lines[index];
  });
}
