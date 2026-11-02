/**
 * Runs inside the page. For each class token it records the first element carrying it: the tag, the
 * computed typography, spacing, border, colour and motion values that the boards fix. Layout sizes
 * that follow from content (width, height) are left out, since the board and the app show different text.
 */
export function extractInPage() {
  const PROPS = [
    "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textTransform", "fontStyle",
    "color", "backgroundColor",
    "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopLeftRadius", "borderTopWidth", "borderTopColor", "borderBottomWidth", "borderLeftWidth",
    "columnGap", "rowGap", "display", "position", "boxShadow", "opacity", "textDecorationLine",
    "animationDuration", "animationTimingFunction", "animationIterationCount",
    "transitionProperty", "transitionDuration", "transitionTimingFunction",
  ];
  const COLOURS = new Set(["color", "backgroundColor", "borderTopColor"]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  /** Any CSS colour (oklch, rgb, hex) as rgba, so the board's oklch and the app's hex compare. */
  const toRgba = (value) => {
    if (!value || value === "transparent") return "rgba(0,0,0,0)";
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgba(${r},${g},${b},${(a / 255).toFixed(2)})`;
  };
  const family = (value) => {
    const first = value.split(",")[0].replace(/["']/g, "").trim();
    return /^(JetBrains Mono|Fira Code|Lilex)$/.test(first) ? first : first;
  };
  const classes = {};
  const MAX_VARIANTS = 8;
  for (const el of document.querySelectorAll("[class]")) {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden") continue;
    const tokens = typeof el.className === "string" ? el.className.split(/\s+/).filter(Boolean) : [];
    let record = null;
    for (const token of tokens) {
      const known = classes[token];
      if (known && known.variants.length >= MAX_VARIANTS) continue;
      if (!record) {
        record = { tag: el.tagName.toLowerCase(), text: (el.textContent || "").trim().slice(0, 30) };
        for (const prop of PROPS) {
          const raw = style[prop];
          record[prop] = prop === "fontFamily" ? family(raw) : COLOURS.has(prop) ? toRgba(raw) : raw;
        }
      }
      if (!known) {
        // The first element stays the class's record; later elements that look different are kept as variants so the
        // comparison can match the board's element with the app's closest one instead of whichever came first.
        classes[token] = { ...record, variants: [record] };
      } else if (!known.variants.some((seen) => PROPS.every((prop) => seen[prop] === record[prop]) && seen.tag === record.tag)) {
        known.variants.push(record);
      }
    }
  }
  const keyframes = {};
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    const walk = (list) => {
      for (const rule of list) {
        if (rule.type === CSSRule.KEYFRAMES_RULE) {
          keyframes[rule.name] = [...rule.cssRules].map((frame) => frame.cssText.replace(/\s+/g, "")).join("");
        } else if (rule.cssRules) walk(rule.cssRules);
      }
    };
    walk(rules);
  }
  return { classes, keyframes };
}
