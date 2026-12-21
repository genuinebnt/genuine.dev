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
  // ── Layout detectors added for the refresh build: the problems a screenshot shows and a computed-style diff misses.
  const CONTROL = "a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=menuitem], [role=switch]";
  const layerOf = (element) => {
    for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
      const position = getComputedStyle(node).position;
      if (position === "fixed" || position === "sticky") return node;
    }
    return null;
  };
  const positioned = (element) => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (getComputedStyle(node).position === "absolute") return true;
    }
    return false;
  };
  const meaningful = all.filter((element) => {
    if (!visible(element) || element.closest("[aria-hidden=true]") || element.closest("svg") && element.tagName !== "svg") return false;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (rect.width < 4 || rect.height < 4 || screenReaderOnly(element, rect, style)) return false;
    if (style.display === "inline" && !element.matches(CONTROL)) return false;
    return element.matches(`${CONTROL}, img, svg`) || (own(element) && style.display !== "contents");
  });

  // Overlap: two things you can read or press that sit on top of each other. Two things in normal flow cannot
  // overlap on purpose, so that is an error; a positioned layer (a badge, a floating bar) may, so it is a warning.
  // The part of a box a reader can see: what an ancestor that clips or scrolls cuts away cannot overlap anything
  // (a chip row that fades at its edge keeps its later chips under the button beside it).
  const shownRect = (element) => {
    const rect = element.getBoundingClientRect();
    let { left, right, top, bottom } = rect;
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) { left = Math.max(left, box.left); right = Math.min(right, box.right); }
      if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
    }
    return { left, right, top, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  };
  const shown = new Map(meaningful.map((element) => [element, shownRect(element)]));
  const MAX_OVERLAPS = 30;
  let overlaps = 0;
  for (let i = 0; i < meaningful.length && overlaps < MAX_OVERLAPS; i++) {
    const a = meaningful[i];
    const ra = shown.get(a);
    for (let j = i + 1; j < meaningful.length && overlaps < MAX_OVERLAPS; j++) {
      const b = meaningful[j];
      if (a.contains(b) || b.contains(a) || layerOf(a) !== layerOf(b)) continue;
      const rb = shown.get(b);
      const width = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const height = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (width < 3 || height < 3) continue;
      const smaller = Math.min(ra.width * ra.height, rb.width * rb.height);
      if (width * height < smaller * 0.15) continue;
      // Text boxes of a wrapped inline-block stack can share a pixel row; only count boxes of real overlap.
      const layered = positioned(a) || positioned(b);
      add("overlap", layered ? "warn" : "error", b, `Sits on top of ${describe(a)} (${Math.round(width)}×${Math.round(height)}px shared)`, { with: describe(a), width: Math.round(width), height: Math.round(height) });
      overlaps += 1;
    }
  }

  // Hit areas: on a touch screen the kit gives every control a 44px target around its look, so two small controls
  // close together can claim the same pixels, and a tap lands on the wrong one.
  if (matchMedia("(pointer: coarse)").matches) {
    const controls = meaningful.filter((element) => element.matches(CONTROL));
    const hit = (element) => {
      const rect = element.getBoundingClientRect();
      const width = Math.max(rect.width, 44);
      const height = Math.max(rect.height, 44);
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return { left: cx - width / 2, right: cx + width / 2, top: cy - height / 2, bottom: cy + height / 2 };
    };
    for (let i = 0; i < controls.length; i++) {
      const a = hit(controls[i]);
      for (let j = i + 1; j < controls.length; j++) {
        if (controls[i].contains(controls[j]) || controls[j].contains(controls[i]) || layerOf(controls[i]) !== layerOf(controls[j])) continue;
        const b = hit(controls[j]);
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (width > 6 && height > 6) {
          add("hit-area-overlap", "warn", controls[j], `Its touch area shares ${Math.round(width)}×${Math.round(height)}px with ${describe(controls[i])}`, { with: describe(controls[i]), width: Math.round(width), height: Math.round(height) });
        }
      }
    }
  }

  // Padding: text that touches the edge of its own border or background looks like a mistake.
  const TIGHT_PX = 4;
  const hasSurface = (style) => ["Top", "Right", "Bottom", "Left"].some((side) => parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== "none")
    || !/rgba?\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)|transparent/.test(style.backgroundColor);
  for (const element of meaningful) {
    if (!own(element) || element.matches("html, body, main, section, article")) continue;
    const style = getComputedStyle(element);
    if (!hasSurface(style) || style.display === "inline" || style.display === "contents") continue;
    const rect = element.getBoundingClientRect();
    if (rect.width > viewportWidth * 0.95) continue;
    const range = document.createRange();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) {
        left = Math.min(left, box.left); right = Math.max(right, box.right); top = Math.min(top, box.top); bottom = Math.max(bottom, box.bottom);
      }
    }
    if (left === Infinity) continue;
    const gaps = { left: left - rect.left, right: rect.right - right };
    const side = Object.keys(gaps).find((name) => gaps[name] < TIGHT_PX);
    if (side && rect.width > 24) add("tight-padding", "warn", element, `Text is ${Math.max(0, Math.round(gaps[side]))}px from the ${side} edge of its box`, { gaps: { left: Math.round(gaps.left), right: Math.round(gaps.right) } });
  }

  // Alignment: blocks stacked in one column whose left edges differ by 1 to 3px are almost aligned, which reads as a slip.
  const parents = new Set(meaningful.map((element) => element.parentElement).filter(Boolean));
  for (const parent of parents) {
    const children = [...parent.children].filter((child) => visible(child) && !child.matches("script, style") && getComputedStyle(child).position === "static" && child.getBoundingClientRect().width > 24);
    if (children.length < 3) continue;
    const boxes = children.map((child) => child.getBoundingClientRect());
    const stacked = boxes.every((box, index) => index === 0 || box.top >= boxes[index - 1].bottom - 1);
    if (!stacked) continue;
    const lefts = boxes.map((box) => box.left);
    const spread = Math.max(...lefts) - Math.min(...lefts);
    if (spread >= 1 && spread <= 3) add("misaligned", "warn", parent, `${children.length} stacked blocks start between ${Math.round(Math.min(...lefts))} and ${Math.round(Math.max(...lefts))}px: almost aligned`, { spread: Math.round(spread * 10) / 10 });
  }
  // Rhythm: in a stack of rows, one gap far bigger than the others reads as a hole, and a box with a lot of empty floor
  // below its content reads as unfinished. Both are warnings: a hero or a dialog can be airy on purpose.
  const LOOSE_MIN_PX = 40;
  const EMPTY_MIN_PX = 48;
  for (const parent of parents) {
    const rows = [...parent.children].filter((child) => visible(child) && !child.matches("script, style") && getComputedStyle(child).position === "static" && child.getBoundingClientRect().height > 8);
    if (rows.length < 3) continue;
    const boxes = rows.map((child) => child.getBoundingClientRect());
    if (!boxes.every((box, index) => index === 0 || box.top >= boxes[index - 1].bottom - 1)) continue;
    const gaps = boxes.slice(1).map((box, index) => Math.round(box.top - boxes[index].bottom));
    const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    gaps.forEach((gap, index) => {
      if (gap > Math.max(LOOSE_MIN_PX, median * 4)) add("loose-gap", "warn", rows[index + 1], `${gap}px of empty space above this row; the other rows are ${median}px apart`, { gap, median });
    });
  }
  for (const element of all) {
    if (element.matches("html, body, main, script, style") || !visible(element) || element.closest("[aria-hidden=true], svg")) continue;
    const style = getComputedStyle(element);
    if (!hasSurface(style) || /(auto|scroll)/.test(style.overflowY) || style.position === "fixed") continue;
    const rect = element.getBoundingClientRect();
    if (rect.height < 120 || rect.width > viewportWidth * 0.95) continue;
    const kids = [...element.children].filter((child) => visible(child) && getComputedStyle(child).position === "static");
    if (kids.length === 0) continue;
    const contentBottom = Math.max(...kids.map((child) => child.getBoundingClientRect().bottom));
    const empty = Math.round(rect.bottom - contentBottom - parseFloat(style.paddingBottom));
    if (empty > Math.max(EMPTY_MIN_PX, rect.height * 0.4)) add("empty-band", "warn", element, `${empty}px of empty space at the bottom of a ${Math.round(rect.height)}px box`, { empty, height: Math.round(rect.height) });
  }
  return findings;
}
