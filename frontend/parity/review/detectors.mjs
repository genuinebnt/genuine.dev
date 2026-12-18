/**
 * Deterministic page detectors (docs/AGENT-PLAN.md §55): exact checks that need no model.
 *
 * `detectInPage` is serialised into the browser by `page.evaluate`, so it must stay self-contained: no imports,
 * no closure over module scope. It returns raw findings (`detector`, `severity`, `selector`, `message`, `box`,
 * `evidence`); the runner adds the screen, theme and viewport and passes them through `makeFinding`.
 * Contrast, console errors, failed requests and layout shift need the page's own lifetime or axe, so the
 * runner collects those.
 */

export const TAP_TARGET_PX = 44;
/** Tap targets only matter where a finger is the pointer. */
export const TOUCH_MAX_WIDTH = 820;

export function detectInPage({ tapTargetPx, touchMaxWidth }) {
  const findings = [];
  const seen = new Set();
  const viewportWidth = document.documentElement.clientWidth;

  const describe = (element) => {
    if (element === document.body) return "body";
    const parts = [];
    for (let node = element; node && node !== document.body && parts.length < 3; node = node.parentElement) {
      const classes = [...node.classList].slice(0, 2).map((name) => `.${CSS.escape(name)}`).join("");
      parts.unshift(node.tagName.toLowerCase() + classes);
    }
    return parts.join(" > ");
  };
  const boxOf = (element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: Math.round(rect.left + scrollX),
      y: Math.round(rect.top + scrollY),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  };
  const add = (detector, severity, element, message, evidence = {}) => {
    const key = `${detector}|${describe(element)}|${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ detector, severity, selector: describe(element), message, box: boxOf(element), evidence });
  };
  const visible = (element) => {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    return element.getClientRects().length > 0;
  };
  /** A scroller, a clip or a fixed layer decides what is "outside" for everything inside it. */
  const containedByAScroller = (element) => {
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (/(auto|scroll|hidden|clip)/.test(style.overflowX) || style.position === "fixed") return true;
    }
    return false;
  };
  /** Visually hidden on purpose (screen-reader-only text): clipped to a pixel or a clip rect. */
  const screenReaderOnly = (element, rect, style) => (style.position === "absolute" && rect.width <= 1 && rect.height <= 1) || /rect\(0(px)?, ?0(px)?, ?0(px)?, ?0(px)?\)|inset\(50%\)/.test(style.clip + style.clipPath);
  const own = (element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());

  const all = [...document.body.querySelectorAll("*")].filter((element) => !element.closest("svg") || element.tagName === "svg");

  // Sideways scroll: the page itself, then the elements that cause it.
  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth > viewportWidth + 1) {
    add("horizontal-overflow", "error", document.body, `The page scrolls sideways: it is ${scrollWidth}px wide in a ${viewportWidth}px window`, { scrollWidth, viewportWidth });
  }

  for (const element of all) {
    if (!visible(element)) continue;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);

    if (rect.width > 0 && rect.right > viewportWidth + 1 && !containedByAScroller(element) && style.position !== "fixed") {
      add("horizontal-overflow", "error", element, `Reaches ${Math.round(rect.right - viewportWidth)}px past the right edge`, { right: Math.round(rect.right), viewportWidth });
    }
    if (rect.width > 0 && rect.left < -1 && !containedByAScroller(element) && style.position !== "fixed") {
      add("outside-viewport", "error", element, `Starts ${Math.round(-rect.left)}px left of the window, out of reach`, { left: Math.round(rect.left) });
    }

    // Parked fully off the top or left (a skip link waiting for focus) is a hiding technique, not a bug.
    if (screenReaderOnly(element, rect, style) || rect.bottom < 0 || rect.right < 0) continue;

    // Text that is cut off with no ellipsis to say so.
    if (own(element) && /(hidden|clip)/.test(style.overflowX) && style.textOverflow !== "ellipsis" && element.scrollWidth > element.clientWidth + 1) {
      add("clipped-text", "warn", element, "Text is cut off with no ellipsis", { scrollWidth: element.scrollWidth, clientWidth: element.clientWidth });
    }
    if (own(element) && /(hidden|clip)/.test(style.overflowY) && !style.webkitLineClamp?.match(/\d/) && element.scrollHeight > element.clientHeight + 2 && style.display !== "-webkit-box") {
      add("clipped-text", "warn", element, "Text is cut off at the bottom", { scrollHeight: element.scrollHeight, clientHeight: element.clientHeight });
    }

    // Something with content that has no room: the textarea-250-px kind of clash shows up as the opposite, so
    // the check also covers media with no size.
    // Text that a control hides at a narrow width on purpose (an icon-only button) is the control's business;
    // the label check below judges whether the control still has a name.
    const insideControl = element.closest("button, a[href], [role=button]");
    if ((own(element) && !insideControl && (rect.height < 1 || rect.width < 1)) || (/^(IMG|CANVAS|VIDEO|SVG)$/i.test(element.tagName) && (rect.height < 1 || rect.width < 1))) {
      add("collapsed-box", "warn", element, "Has content but no size", { width: rect.width, height: rect.height });
    }

    // Tap targets where a finger is the pointer. Links inside a sentence are exempt (WCAG 2.5.8).
    if (viewportWidth <= touchMaxWidth && element.matches("a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=menuitem]")) {
      const inline = style.display === "inline" && element.closest("p, li, dd, td, blockquote");
      if (!inline && (rect.width < tapTargetPx || rect.height < tapTargetPx)) {
        add("tap-target", "warn", element, `Tap target is ${Math.round(rect.width)}×${Math.round(rect.height)}px, under ${tapTargetPx}px`, { width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    }

    if (element.tagName === "IMG" && !element.hasAttribute("alt")) {
      add("missing-alt", "error", element, "Image has no alt attribute (use alt=\"\" if it is decoration)", { src: element.getAttribute("src")?.slice(0, 120) ?? null });
    }

    if (element.matches("button, a[href], [role=button], [role=tab], [role=menuitem]")) {
      const named = element.getAttribute("aria-label")?.trim() || element.getAttribute("aria-labelledby") || element.getAttribute("title")?.trim()
        || element.textContent.trim() || element.querySelector("img[alt]:not([alt=''])");
      if (!named) add("missing-label", "error", element, "Control has no accessible name");
    }
    if (element.matches("input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea")) {
      const labelled = element.getAttribute("aria-label")?.trim() || element.getAttribute("aria-labelledby") || element.closest("label")
        || (element.id && document.querySelector(`label[for="${CSS.escape(element.id)}"]`)) || element.getAttribute("title")?.trim();
      if (!labelled) add("missing-label", "error", element, "Field has no label (a placeholder is not a label)");
    }
  }
  return findings;
}
