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

  // Nothing changes while this runs, so each element's box and style are read once: the checks below ask for them
  // millions of times on a long page.
  const kept = (read) => {
    const answers = new Map();
    return (element) => {
      if (!answers.has(element)) answers.set(element, read(element));
      return answers.get(element);
    };
  };
  const rectOf = kept((element) => element.getBoundingClientRect());
  const styleOf = kept((element) => getComputedStyle(element));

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
    const rect = rectOf(element);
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
  const visible = kept((element) => {
    if (styleOf(element).display === "none") return false;
    // An ancestor's opacity or content-visibility hides this too: a closed popup is not on the page.
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && element.getClientRects().length > 0;
  });
  /** A scroller, a clip or a fixed layer decides what is "outside" for everything inside it. */
  const containedByAScroller = (element) => {
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const style = styleOf(node);
      if (/(auto|scroll|hidden|clip)/.test(style.overflowX) || style.position === "fixed") return true;
    }
    return false;
  };
  /** Visually hidden on purpose (screen-reader-only text): clipped to a pixel or a clip rect. */
  const screenReaderOnly = (element, rect, style) => (style.position === "absolute" && rect.width <= 1 && rect.height <= 1) || /rect\(0(px)?, ?0(px)?, ?0(px)?, ?0(px)?\)|inset\(50%\)/.test(style.clip + style.clipPath);
  /** Words kept only to hold a place, as in a panel that stands for a drawing still on its way: nobody misses what is cut off. */
  const unseenWords = (style) => /^rgba\(.*, 0\)$/.test(style.color) && style.webkitBackgroundClip !== "text";
  /** Line numbers beside a code field: clipped, and moved along when the field beside them is scrolled. */
  const followsAScroller = (element) =>
    element.closest("[aria-hidden=true]") !== null &&
    [...element.parentElement.querySelectorAll("*")].some((beside) => beside !== element && /(auto|scroll)/.test(styleOf(beside).overflowY) && Math.abs(beside.scrollHeight - element.scrollHeight) <= 2);
  const own = (element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());

  const all = [...document.body.querySelectorAll("*")].filter((element) => !element.closest("svg") || element.tagName === "svg");

  // Sideways scroll: the page itself, then the elements that cause it.
  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth > viewportWidth + 1) {
    add("horizontal-overflow", "error", document.body, `The page scrolls sideways: it is ${scrollWidth}px wide in a ${viewportWidth}px window`, { scrollWidth, viewportWidth });
  }

  for (const element of all) {
    if (!visible(element)) continue;
    const rect = rectOf(element);
    const style = styleOf(element);

    if (rect.width > 0 && rect.right > viewportWidth + 1 && !containedByAScroller(element) && style.position !== "fixed") {
      add("horizontal-overflow", "error", element, `Reaches ${Math.round(rect.right - viewportWidth)}px past the right edge`, { right: Math.round(rect.right), viewportWidth });
    }
    // Wholly off the edge is a hiding technique (a honeypot field, a skip link waiting for focus), not a bug.
    if (rect.width > 0 && rect.left < -1 && rect.right > 0 && !containedByAScroller(element) && style.position !== "fixed") {
      add("outside-viewport", "error", element, `Starts ${Math.round(-rect.left)}px left of the window, out of reach`, { left: Math.round(rect.left) });
    }

    // Parked fully off the top or left (a skip link waiting for focus) is a hiding technique, not a bug.
    if (screenReaderOnly(element, rect, style) || rect.bottom < 0 || rect.right < 0) continue;

    // Text that is cut off with no ellipsis to say so. Clamped lines that run over end in one of their own.
    const clamped = style.webkitLineClamp?.match(/\d/) && element.scrollHeight > element.clientHeight + 2;
    if (own(element) && !unseenWords(style) && /(hidden|clip)/.test(style.overflowX) && style.textOverflow !== "ellipsis" && !clamped && element.scrollWidth > element.clientWidth + 1) {
      add("clipped-text", "warn", element, "Text is cut off with no ellipsis", { scrollWidth: element.scrollWidth, clientWidth: element.clientWidth });
    }
    if (own(element) && !unseenWords(style) && /(hidden|clip)/.test(style.overflowY) && !style.webkitLineClamp?.match(/\d/) && element.scrollHeight > element.clientHeight + 2 && style.display !== "-webkit-box" && !followsAScroller(element)) {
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
  // Asked once per pair of elements below, so each answer is kept: on a long post that is millions of style reads.
  const layers = new Map();
  const layerOf = (element) => {
    if (!element || element === document.documentElement) return null;
    if (!layers.has(element)) {
      const position = styleOf(element).position;
      layers.set(element, position === "fixed" || position === "sticky" ? element : layerOf(element.parentElement));
    }
    return layers.get(element);
  };
  /** As `layerOf`, counting a menu or popover that floats over the page from inside its own box too. */
  const planeOf = kept((element) => {
    for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
      const { position, zIndex } = styleOf(node);
      if (position === "fixed" || position === "sticky" || (position === "absolute" && zIndex !== "auto")) return node;
    }
    return null;
  });
  /** A link that wraps is two short boxes, and the box round both covers words that are not in it. */
  const linesMeet = (a, b) => [...a.getClientRects()].some((one) => [...b.getClientRects()].some((other) =>
    Math.min(one.right, other.right) - Math.max(one.left, other.left) >= 3 && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) >= 3));
  const positioned = (element) => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (styleOf(node).position === "absolute") return true;
    }
    return false;
  };
  const meaningful = all.filter((element) => {
    if (!visible(element) || element.closest("[aria-hidden=true]") || element.closest("svg") && element.tagName !== "svg") return false;
    const rect = rectOf(element);
    const style = styleOf(element);
    if (rect.width < 4 || rect.height < 4 || screenReaderOnly(element, rect, style)) return false;
    if (style.display === "inline" && !element.matches(CONTROL)) return false;
    return element.matches(`${CONTROL}, img, svg`) || (own(element) && style.display !== "contents");
  });

  // Overlap: two things you can read or press that sit on top of each other. Two things in normal flow cannot
  // overlap on purpose, so that is an error; a positioned layer (a badge, a floating bar) may, so it is a warning.
  // The part of a box a reader can see: what an ancestor that clips or scrolls cuts away cannot overlap anything
  // (a chip row that fades at its edge keeps its later chips under the button beside it).
  const shownRect = (element) => {
    const rect = rectOf(element);
    let { left, right, top, bottom } = rect;
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const style = styleOf(node);
      const box = rectOf(node);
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
      const rb = shown.get(b);
      const width = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const height = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (width < 3 || height < 3 || a.contains(b) || b.contains(a) || layerOf(a) !== layerOf(b)) continue;
      const smaller = Math.min(ra.width * ra.height, rb.width * rb.height);
      if (width * height < smaller * 0.15) continue;
      if ((styleOf(a).display === "inline" || styleOf(b).display === "inline") && !linesMeet(a, b)) continue;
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
      const rect = rectOf(element);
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
    const style = styleOf(element);
    if (!hasSurface(style) || style.display === "inline" || style.display === "contents") continue;
    const rect = rectOf(element);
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
    const children = [...parent.children].filter((child) => visible(child) && !child.matches("script, style") && styleOf(child).position === "static" && rectOf(child).width > 24);
    if (children.length < 3) continue;
    const boxes = children.map((child) => rectOf(child));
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
    const rows = [...parent.children].filter((child) => visible(child) && !child.matches("script, style") && styleOf(child).position === "static" && rectOf(child).height > 8);
    if (rows.length < 3) continue;
    const boxes = rows.map((child) => rectOf(child));
    if (!boxes.every((box, index) => index === 0 || box.top >= boxes[index - 1].bottom - 1)) continue;
    const gaps = boxes.slice(1).map((box, index) => Math.round(box.top - boxes[index].bottom));
    const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    gaps.forEach((gap, index) => {
      if (gap > Math.max(LOOSE_MIN_PX, median * 4)) add("loose-gap", "warn", rows[index + 1], `${gap}px of empty space above this row; the other rows are ${median}px apart`, { gap, median });
    });
  }
  for (const element of all) {
    if (element.matches("html, body, main, script, style") || !visible(element) || element.closest("[aria-hidden=true], svg")) continue;
    const style = styleOf(element);
    if (!hasSurface(style) || /(auto|scroll)/.test(style.overflowY) || style.position === "fixed") continue;
    const rect = rectOf(element);
    if (rect.height < 120 || rect.width > viewportWidth * 0.95) continue;
    const kids = [...element.children].filter((child) => visible(child) && styleOf(child).position === "static");
    if (kids.length === 0) continue;
    const contentBottom = Math.max(...kids.map((child) => rectOf(child).bottom));
    const empty = Math.round(rect.bottom - contentBottom - parseFloat(style.paddingBottom));
    if (empty > Math.max(EMPTY_MIN_PX, rect.height * 0.4)) add("empty-band", "warn", element, `${empty}px of empty space at the bottom of a ${Math.round(rect.height)}px box`, { empty, height: Math.round(rect.height) });
  }
  // ── Detectors for the bugs a person reported from screenshots (docs/UI-GUIDELINES.md says which rule each one holds).
  const CLIPS = /(hidden|clip)/;
  const SCROLLS = /(auto|scroll)/;
  const POPUP = "[role=dialog], [role=menu], [role=listbox], [role=tooltip], [popover]";
  const side = (style, name) => parseFloat(style[`border${name}Width`]) > 0 && style[`border${name}Style`] !== "none" && !/, 0\)$|transparent/.test(style[`border${name}Color`]);
  const clipped = (element, rect) => {
    let { left, right, top, bottom } = rect;
    for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
      const style = styleOf(node);
      const box = rectOf(node);
      if (style.overflowX !== "visible") { left = Math.max(left, box.left); right = Math.min(right, box.right); }
      if (style.overflowY !== "visible") { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
    }
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  };
  const textRects = (element) => {
    const range = document.createRange();
    const rects = [];
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
      range.selectNodeContents(node);
      rects.push(...[...range.getClientRects()].map((rect) => clipped(element, rect)));
    }
    return rects.filter((rect) => rect.width > 1 && rect.height > 1);
  };
  const drawn = all.filter((element) => {
    if (!visible(element) || element.closest("[aria-hidden=true]")) return false;
    const rect = rectOf(element);
    return rect.width >= 4 && rect.height >= 4 && !screenReaderOnly(element, rect, styleOf(element));
  });

  // Spills: something drawn past the border of the card or control that holds it.
  const spilled = new Set();
  for (const element of drawn) {
    if (element.closest(POPUP) === element || spilled.has(element.parentElement)) {
      if (spilled.has(element.parentElement)) spilled.add(element);
      continue;
    }
    const look = styleOf(element);
    if (look.position === "fixed") continue;
    // Only what is painted can be seen outside: an unframed wrapper or a transparent field shows its text, not its box.
    // A table's cell is a box of its own, lines or not: past its edge begin the words of the next column.
    const cell = look.display === "table-cell";
    const painted = !cell && (hasSurface(look) || element.matches("img, svg, canvas, video, table, pre"));
    const marks = painted ? [rectOf(element)] : textRects(element);
    if (marks.length === 0) continue;
    for (let box = cell ? element : element.parentElement; box && box !== document.body; box = box.parentElement) {
      const style = styleOf(box);
      if (style.overflowX !== "visible" || style.position === "fixed" || box.matches(POPUP)) break;
      const sides = style.display === "table-cell" || (side(style, "Left") && side(style, "Right"));
      const ends = side(style, "Top") && side(style, "Bottom");
      if (!sides && !ends) continue;
      const frame = rectOf(box);
      // A tooltip or floating label sits wholly outside on purpose; a spill starts inside and crosses the border.
      const inside = marks.some((rect) => Math.min(rect.right, frame.right) > Math.max(rect.left, frame.left) && Math.min(rect.bottom, frame.bottom) > Math.max(rect.top, frame.top));
      if (!inside && look.position === "absolute") break;
      // A count hangs on its button's corner by design (the bell, the assistant).
      const count = look.position === "absolute" && box.matches(CONTROL) && /^\d+$/.test(element.textContent.trim()) && element.getBoundingClientRect().height <= 20;
      if (count) break;
      const past = Math.max(...marks.map((rect) => Math.max(
        sides ? Math.max(rect.right - frame.right, frame.left - rect.left) : 0,
        ends ? Math.max(rect.bottom - frame.bottom, frame.top - rect.top) : 0,
      )));
      if (past > 2) {
        spilled.add(element);
        add("spills-box", "error", element, `Reaches ${Math.round(past)}px outside ${describe(box)}`, { box: describe(box), past: Math.round(past) });
      }
      break;
    }
  }

  // Cut off: a control or a panel that is partly clipped and has nothing to scroll it into view with.
  for (const element of drawn) {
    // A page put aside for a panel (`inert`) cannot be pressed until it is back.
    if (!element.matches(`${CONTROL}, ${POPUP}`) || element.closest("[inert]")) continue;
    const rect = rectOf(element);
    let reachable = false;
    // What is fixed is placed on the window, so the boxes around it clip nothing of it or of what it holds.
    for (let node = element; node && node !== document.body && !reachable; node = styleOf(node).position === "fixed" ? null : node.parentElement) {
      if (node === element) continue;
      const style = styleOf(node);
      if (SCROLLS.test(style.overflowX) || SCROLLS.test(style.overflowY)) reachable = true;
      else if (CLIPS.test(style.overflowX) || CLIPS.test(style.overflowY)) {
        const frame = rectOf(node);
        const width = Math.max(0, Math.min(rect.right, frame.right) - Math.max(rect.left, frame.left));
        const height = Math.max(0, Math.min(rect.bottom, frame.bottom) - Math.max(rect.top, frame.top));
        const shownShare = (width * height) / (rect.width * rect.height);
        if (shownShare > 0.05 && shownShare < 0.9) {
          add("cut-off", "error", element, `Only ${Math.round(shownShare * 100)}% of it shows inside ${describe(node)}, which does not scroll`, { by: describe(node) });
          break;
        }
      }
    }
    const selfScrolls = SCROLLS.test(styleOf(element).overflowY);
    if (!reachable && layerOf(element) && element.matches(POPUP) && !selfScrolls) {
      const past = Math.max(-rect.left, -rect.top, rect.right - viewportWidth, rect.bottom - innerHeight);
      if (past > 2) add("cut-off", "error", element, `The panel reaches ${Math.round(past)}px off the screen`, { past: Math.round(past) });
    }
  }

  // A side panel as tall as the window that starts further down hangs off the bottom: scrolling inside it never shows its end.
  const inScroller = (element) => {
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) if (SCROLLS.test(styleOf(node).overflowY) && node.scrollHeight > node.clientHeight + 1) return true;
    return false;
  };
  if (scrollY === 0) {
    for (const element of drawn) {
      const style = styleOf(element);
      if (!SCROLLS.test(style.overflowY) || !(element.matches("aside") || layerOf(element)) || inScroller(element)) continue;
      const rect = rectOf(element);
      if (rect.height < innerHeight * 0.75 || rect.top < 0 || rect.top > innerHeight * 0.4) continue;
      // A panel in the page's own flow comes into view as the page scrolls; a pinned one does not.
      if (!layerOf(element) && document.documentElement.scrollHeight >= rect.bottom) continue;
      const past = Math.round(rect.bottom - innerHeight);
      if (past > 2) add("cut-off", "error", element, `The scrolling panel starts ${Math.round(rect.top)}px down and ends ${past}px below the window`, { past, top: Math.round(rect.top) });
    }
  }

  // Wrapping: a button label on two lines, or a short row of controls that breaks onto a second one, on a wide screen.
  if (viewportWidth >= 1024) {
    for (const element of drawn) {
      // A button that is a sentence someone wrote (press it to edit it) has as many lines as the sentence, and says so with `data-sentence`.
      if (element.matches("button, [role=tab], .k-btn") && !element.hasAttribute("data-sentence") && rectOf(element).height < 72) {
        const lines = new Set(textRects(element).map((rect) => Math.round(rect.top / 4)));
        if (lines.size > 1) add("wrapped-row", "error", element, "The button's label wraps onto a second line");
      }
      const style = styleOf(element);
      if (!style.display.includes("flex") || style.flexWrap !== "wrap" || style.flexDirection !== "row") continue;
      const items = [...element.children].filter((child) => visible(child) && styleOf(child).position !== "absolute");
      // Suggestions and tags are a cloud, as many as there are and as long as they come, which fills as many lines as it needs. One that is not
      // all chips says so with `data-cloud`.
      if (element.hasAttribute("data-cloud") || items.every((child) => child.matches(".k-chip"))) continue;
      if (items.length < 2 || items.length > 8 || !items.every((child) => child.matches(`${CONTROL}, .k-seg`))) continue;
      // Suggestion chips flow onto a second line by design (board Refresh16).
      if (items.every((child) => child.matches("button.k-chip"))) continue;
      // A narrow rail or card stacks its links and chips by design; a row of actions there is still meant to be a row.
      if (rectOf(element).width < 360 && !items.every((child) => child.matches("button, .k-btn"))) continue;
      const boxes = items.map((child) => rectOf(child)).sort((a, b) => a.top - b.top);
      let rows = 1;
      let floor = boxes[0].bottom;
      for (const box of boxes.slice(1)) {
        if (box.top >= floor - 1) rows += 1;
        floor = Math.max(floor, box.bottom);
      }
      if (rows > 1) add("wrapped-row", "error", element, `${items.length} controls in one row wrap onto ${rows}`, { rows });
    }
  }

  // Highlight: the pill behind a segmented control must sit exactly under the option that is on. The kit draws it as
  // `::before`, one column wide, moved `--at` columns along, which is wrong as soon as the columns are not equal.
  for (const element of drawn) {
    const pill = getComputedStyle(element, "::before");
    if (pill.position !== "absolute" || pill.content === "none" || Number(pill.opacity) === 0) continue;
    const options = [...element.children].filter((child) => child.matches("button, a, [role=radio], [role=tab]"));
    const chosen = options.find((child) => child.matches(".on, [aria-checked=true], [aria-selected=true]"));
    if (!chosen || options.length < 2) continue;
    const width = parseFloat(pill.width);
    const at = Number(pill.getPropertyValue("--at")) || 0;
    if (!Number.isFinite(width)) continue;
    const rect = rectOf(chosen);
    const left = rectOf(options[0]).left + at * (width + (parseFloat(styleOf(element).columnGap) || 0));
    const off = Math.max(Math.abs(width - rect.width), Math.abs(left - rect.left));
    if (off > 3) add("highlight-mismatch", "error", element, `The highlight is ${Math.round(off)}px off the selected option`, { pill: Math.round(width), option: Math.round(rect.width) });
  }

  // Crammed: text hard against a bordered control it does not belong to (a caption under a field, a label beside one).
  const CRAMMED_PX = 5;
  // A field is often drawn by the box around a bare input (a search box with its icon), so that box counts too.
  const framed = drawn.filter((element) => (element.matches(`${CONTROL}, .k-seg, [role=radiogroup]`) || (rectOf(element).height < 64 && element.querySelector("input, textarea, select"))) && !element.matches("a:not([class])") && ["Top", "Bottom", "Left", "Right"].every((name) => side(styleOf(element), name)));
  // `drawn`, not `meaningful`: a bare `<span>` caption is inline and is exactly what ends up crammed under a field.
  const written = drawn.filter((element) => own(element) && !element.closest(CONTROL));
  /** The pane this text has been scrolled in, if any: how close it is to things outside that pane is chance. */
  const scrolledIn = kept((element) => {
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) if (node.scrollTop > 0) return node;
    return null;
  });
  const frameOf = kept((control) => clipped(control.parentElement, rectOf(control)));
  for (const text of written) {
    const rects = textRects(text);
    if (rects.length === 0) continue;
    for (const control of framed) {
      if (control.contains(text) || text.contains(control) || (scrolledIn(text) && !scrolledIn(text).contains(control)) || planeOf(control) !== planeOf(text)) continue;
      const frame = frameOf(control);
      if (frame.width <= 0 || frame.height <= 0) continue;
      for (const rect of rects.filter((each) => each.width > 1 && each.height > 1)) {
        const across = Math.min(rect.right, frame.right) - Math.max(rect.left, frame.left);
        const down = Math.min(rect.bottom, frame.bottom) - Math.max(rect.top, frame.top);
        const above = Math.max(frame.top - rect.bottom, rect.top - frame.bottom);
        const beside = Math.max(frame.left - rect.right, rect.left - frame.right);
        // Words on a line sit a space away from an inline control; only a label laid out as its own box can be crammed sideways.
        const sideways = down > 6 && beside >= 0 && styleOf(text).display !== "inline";
        const gap = across > 8 && above >= 0 ? above : sideways ? beside : null;
        if (gap !== null && gap < CRAMMED_PX) {
          add("crammed", "error", text, `Text is ${Math.round(gap)}px from ${describe(control)}`, { control: describe(control), gap: Math.round(gap) });
          break;
        }
      }
    }
  }

  // Two rounded boxes, one under the other with no room between: a gap was left out. Joined boxes have square corners where they meet.
  const TOUCHING_PX = 3;
  const corner = (element, name) => parseFloat(styleOf(element)[name]);
  const boxes = drawn.filter((element) => rectOf(element).width >= 60 && rectOf(element).height >= 20 && ["Top", "Bottom", "Left", "Right"].every((name) => side(styleOf(element), name)));
  for (const upper of boxes) {
    if (corner(upper, "borderBottomLeftRadius") < 4) continue;
    const above = frameOf(upper);
    for (const lower of boxes) {
      if (upper.contains(lower) || lower.contains(upper)) continue;
      const below = frameOf(lower);
      const gap = below.top - above.bottom;
      if (gap < -1 || gap >= TOUCHING_PX || above.height <= 0 || below.height <= 0 || corner(lower, "borderTopLeftRadius") < 4) continue;
      if (Math.min(above.right, below.right) - Math.max(above.left, below.left) < 40 || planeOf(upper) !== planeOf(lower) || scrolledIn(upper) !== scrolledIn(lower)) continue;
      add("touching", "error", lower, `Is ${Math.max(0, Math.round(gap))}px under ${describe(upper)}`, { above: describe(upper) });
    }
  }

  // A theme's drawings: the same one twice at one place looks right, but each more takes its share of every frame, and its faint edges add up.
  const pieces = all.filter((element) => element.matches(".fest-piece"));
  const pictureOf = kept((piece) => [...piece.querySelectorAll("canvas")].map((canvas) => canvas.toDataURL()).join());
  pieces.forEach((piece, at) => {
    const isOver = (other) => other.parentElement === piece.parentElement && other.style.cssText === piece.style.cssText;
    if (pieces.slice(0, at).some((other) => isOver(other) && pictureOf(piece) && pictureOf(other) === pictureOf(piece))) add("drawn-twice", "error", piece, "The same drawing is at this place already");
  });

  // Sticky columns: content in a neighbouring column that reaches into a sticky rail will slide under or over it.
  for (const rail of drawn) {
    // A toolbar that follows its own block is meant to lie over that block's corner, and what only stays put in a strip that
    // scrolls sideways never meets the columns.
    const { position, top, bottom } = styleOf(rail);
    if (position !== "sticky" || (top === "auto" && bottom === "auto") || rail.matches("[role=toolbar]")) continue;
    const stuck = rectOf(rail);
    if (stuck.width > viewportWidth * 0.5) continue;
    const column = rail.parentElement;
    const row = column?.parentElement;
    if (!row || row === document.body) continue;
    const lane = rectOf(column);
    for (const element of drawn) {
      if (!row.contains(element) || column.contains(element) || element.contains(column) || layerOf(element)) continue;
      const rect = rectOf(element);
      if (Math.min(rect.right, stuck.right) - Math.max(rect.left, stuck.left) <= 8 || rect.bottom <= lane.top || rect.top >= lane.bottom) continue;
      if (!element.matches("img, svg, table, pre, figure") && !hasSurface(styleOf(element))) continue;
      add("sticky-collision", "error", element, `Reaches into the column of the sticky ${describe(rail)}, so they collide on scroll`, { rail: describe(rail) });
    }
  }
  return findings;
}
