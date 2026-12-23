/**
 * An assistant answer as the chat shows it: the model's Markdown rendered by the site's own renderer (the WebAssembly
 * build the editor uses), then made safe and highlighted here.
 *
 * The renderer passes raw HTML through, because the owner writes it on purpose in posts. Model text is not the owner's:
 * a page or a post the model read can carry instructions, so the answer is sanitized as if a stranger wrote it. Images,
 * media, frames, forms, styles and SVG references are dropped, because each can load a URL that carries what the model
 * read out of the site. Links stay, opening in a new tab so a click never leaves the chat, except a link to an admin page that
 * does not exist: a model can make up an address, and its words are better than a dead link.
 *
 * A reader's answer (board 39, M435) is stricter: its links reach only a section of this post (`#id`) and a post of this site
 * (`/writing/slug`); every other address shows as its words, so a reply can never send a reader off the site.
 */

import DOMPurify from "dompurify";
import { isAdminPage } from "../adminPages";
import { isAdminPath } from "../navigation";
import { highlightLines, languageFor } from "../codeProject/highlight";

const FORBID_TAGS = [
  "img", "picture", "source", "video", "audio", "track", "iframe", "frame", "object", "embed", "script", "style", "link",
  "meta", "base", "form", "input", "textarea", "select", "option", "use", "image", "feImage", "foreignObject", "animate",
  "set", "animateMotion", "animateTransform",
];

const FORBID_ATTR = ["style", "srcset", "action", "formaction", "xlink:href", "background", "poster", "ping"];

/** The most of a link's address its tip shows; a longer one says how long it is. */
const MAX_TIP_CHARS = 160;

/** A post, a wiki page or a note of this site, with nothing but its section behind the address. */
const SITE_PAGE = /^\/(writing|wiki|til)\/[a-z0-9/-]+(#\S*)?$/;

let purifier: ReturnType<typeof DOMPurify> | null = null;
const copiedCode = new WeakMap<Element, string>();

// An instance of its own, so the link hook never reaches other users of DOMPurify on the page.
function answerPurifier(): ReturnType<typeof DOMPurify> {
  if (purifier) return purifier;
  purifier = DOMPurify();
  // A code block's Copy button carries the code in `data-copy`. DOMPurify drops any attribute whose text could close a `<title>` or a
  // `<style>` element, and a hook cannot overrule that, so an XML or SVG listing lost its Copy. The value is set aside here and put back
  // by `answerHtml` once sanitizing is done; it is escaped text that only ever goes to the clipboard.
  purifier.addHook("uponSanitizeAttribute", (node, data) => {
    if (data.attrName !== "data-copy" || !node.classList.contains("cb-cp")) return;
    copiedCode.set(node, data.attrValue);
    data.attrValue = "";
  });
  purifier.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName !== "A" || (node.getAttribute("href") ?? "").startsWith("#")) return;
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer nofollow");
    // The words of a link are the model's; its address is where a click goes, and what it carries there. A page of this
    // site carries nothing out, and its card (`LinkPreview`) says what it is.
    const href = node.getAttribute("href") ?? "";
    if (SITE_PAGE.test(href)) return;
    node.setAttribute("data-tip", href.length > MAX_TIP_CHARS ? `${href.slice(0, MAX_TIP_CHARS)}… (${href.length} characters)` : href);
  });
  return purifier;
}

/** Where an answer's links may lead: anywhere (the owner's assistant) or only this post's sections and this site's posts. */
export type LinkPolicy = "anywhere" | "site";

// A post, or one of its sections (the assistant's passage search cites the heading).
const SITE_POST = /^\/writing\/[a-z0-9-]+\/?(#\S*)?$/;

/** Whether a link points into this site's admin at an address no page answers. */
function deadAdminLink(href: string): boolean {
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return false;
  }
  return url.origin === window.location.origin && isAdminPath(url.pathname) && !isAdminPage(url.pathname);
}

/** Make rendered answer HTML safe to insert, with its code blocks highlighted. Returns `null` without a DOM. */
export function answerHtml(rendered: string, links: LinkPolicy = "anywhere"): string | null {
  if (typeof window === "undefined" || !DOMPurify.isSupported) return null;
  const body = answerPurifier().sanitize(rendered, {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS,
    FORBID_ATTR,
    RETURN_DOM: true,
  });
  if (!body) return null;
  body.querySelectorAll(".cb-cp[data-copy]").forEach((button) => {
    const code = copiedCode.get(button);
    if (code !== undefined) button.setAttribute("data-copy", code);
  });
  // A chat has no page to run code on, and a heading anchor would point at nothing.
  body.querySelectorAll("button[data-run], a.anchor").forEach((element) => element.remove());
  body.querySelectorAll("a").forEach((anchor) => {
    const href = anchor.getAttribute("href") ?? "";
    if (href.startsWith("#") && anchor.textContent?.trim().startsWith("§")) anchor.classList.add("cite");
    if (links === "anywhere") {
      if (deadAdminLink(href)) anchor.replaceWith(...Array.from(anchor.childNodes));
      return;
    }
    if (SITE_POST.test(href)) {
      anchor.removeAttribute("target");
      anchor.removeAttribute("rel");
    } else if (!href.startsWith("#")) {
      anchor.replaceWith(...Array.from(anchor.childNodes));
    }
  });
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
