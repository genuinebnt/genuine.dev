/**
 * Tile measurement and comparison for the refresh boards (docs/redesign/REFRESH.md).
 *
 * `measureInPage` runs in the browser (it is serialised, so it stays self-contained) and lists every item a person
 * can see in a root element: text, controls, images and icons, each with its box relative to the root and the style
 * that makes it look the way it does. `compareTiles` pairs the board's items with the app's and reports every
 * difference. Nothing here knows a class name: the boards draw tiles with mock-only classes, so items are paired by
 * what they say and what they are.
 */

/** Computed properties that decide how an item looks. */
export const STYLE_PROPS = [
  "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textTransform", "textAlign", "color", "backgroundColor",
  "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopColor", "borderTopLeftRadius",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "opacity", "boxShadow", "textDecorationLine",
];
const LENGTHS = new Set(["fontSize", "lineHeight", "letterSpacing", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopLeftRadius", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]);
const COLOURS = new Set(["color", "backgroundColor", "borderTopColor"]);

export function measureInPage({ rootSelector, stageSelector, props, withText }) {
  const stage = stageSelector ? document.querySelector(stageSelector) : document;
  const root = stage?.querySelector(rootSelector);
  if (!root) return null;
  const rootRect = root.getBoundingClientRect();
  const CONTROL = "a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=menuitem], [role=switch]";
  const visible = (element) => {
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0 && element.getClientRects().length > 0;
  };
  const ownText = (element) => [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join(" ").replace(/\s+/g, " ").trim();
  // A board written in oklch() and an app that resolves the same token to rgb() are one colour: compare them as pixels.
  const swatch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  swatch.canvas.width = swatch.canvas.height = 1;
  const toRgb = (value) => {
    if (!/^(oklch|oklab|lab|lch|color)\(/.test(value)) return value;
    swatch.clearRect(0, 0, 1, 1);
    swatch.fillStyle = "#000";
    swatch.fillStyle = value;
    swatch.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = swatch.getImageData(0, 0, 1, 1).data;
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
  };
  const items = [];
  for (const element of [root, ...root.querySelectorAll("*")]) {
    if (!visible(element) || (element.closest("svg") && element.tagName.toLowerCase() !== "svg")) continue;
    const text = ownText(element);
    const control = element.matches(CONTROL);
    const media = /^(img|svg|canvas|video)$/i.test(element.tagName);
    if (!text && !control && !media) continue;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const record = { tag: element.tagName.toLowerCase(), text: withText ? text : "", control, x: rect.left - rootRect.left, y: rect.top - rootRect.top, width: rect.width, height: rect.height, style: {} };
    for (const prop of props) record.style[prop] = /Color$|^color$/.test(prop) ? toRgb(style[prop]) : style[prop];
    record.style.fontFamily = (style.fontFamily.split(",")[0] ?? "").replace(/["']/g, "").trim();
    items.push(record);
  }
  return { width: rootRect.width, height: rootRect.height, items };
}

function sameStyle(prop, a, b) {
  if (a === b) return true;
  if (LENGTHS.has(prop)) {
    const x = parseFloat(a), y = parseFloat(b);
    return Math.abs((Number.isNaN(x) ? 0 : x) - (Number.isNaN(y) ? 0 : y)) <= 0.5;
  }
  if (COLOURS.has(prop)) {
    const parse = (value) => value.match(/[\d.]+/g)?.map(Number) ?? [];
    const [p, q] = [parse(a), parse(b)];
    const alpha = (list) => (list.length === 4 ? list[3] : 1);
    return p.length >= 3 && q.length >= 3 && p.slice(0, 3).every((v, i) => Math.abs(v - q[i]) <= 3) && Math.abs(alpha(p) - alpha(q)) <= 0.05;
  }
  return false;
}

const keyOf = (item, textMode) => (item.text && textMode === "exact" ? `t:${item.text}` : `n:${item.tag}${item.control ? ":control" : ""}`);

/** Longest common subsequence of the two key lists, as pairs of indexes. */
function align(boardKeys, appKeys) {
  const n = boardKeys.length, m = appKeys.length;
  const table = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i][j] = boardKeys[i] === appKeys[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < n && j < m;) {
    if (boardKeys[i] === appKeys[j]) { pairs.push([i, j]); i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

const label = (item) => (item.text ? `“${item.text.slice(0, 40)}”` : `<${item.tag}${item.control ? " control" : ""}>`);

/**
 * Differences between a board tile and the app's version of it. Each is `{ kind, severity, message }`; every one is an
 * error, because the aim is no deviation. `tolerancePx` is the slack on positions and sizes.
 */
export function compareTiles(board, app, { tolerancePx = 1.5, textMode = "exact", ignoreStyle = [], ignoreExtra = false } = {}) {
  const differences = [];
  const add = (kind, message) => differences.push({ kind, severity: "error", message });
  if (Math.abs(board.width - app.width) > tolerancePx) add("size", `Width is ${Math.round(app.width)}px, the board draws ${Math.round(board.width)}px`);
  if (Math.abs(board.height - app.height) > tolerancePx) add("size", `Height is ${Math.round(app.height)}px, the board draws ${Math.round(board.height)}px`);
  const pairs = align(board.items.map((item) => keyOf(item, textMode)), app.items.map((item) => keyOf(item, textMode)));
  // Items between two matched anchors that are the same kind of thing but say something else are reworded, not missing.
  const anchors = [[-1, -1], ...pairs, [board.items.length, app.items.length]];
  const kind = (item) => `${item.tag}${item.control ? ":control" : ""}`;
  for (let k = 0; k + 1 < anchors.length; k++) {
    const boardGap = [], appGap = [];
    for (let i = anchors[k][0] + 1; i < anchors[k + 1][0]; i++) boardGap.push(i);
    for (let j = anchors[k][1] + 1; j < anchors[k + 1][1]; j++) appGap.push(j);
    while (boardGap.length && appGap.length && kind(board.items[boardGap[0]]) === kind(app.items[appGap[0]])) {
      pairs.push([boardGap.shift(), appGap.shift()]);
    }
  }
  pairs.sort((x, y) => x[0] - y[0]);
  const pairedBoard = new Set(pairs.map(([i]) => i));
  const pairedApp = new Set(pairs.map(([, j]) => j));
  board.items.forEach((item, i) => { if (!pairedBoard.has(i)) add("missing", `Missing in the app: ${label(item)}`); });
  if (!ignoreExtra) app.items.forEach((item, j) => { if (!pairedApp.has(j)) add("extra", `Not on the board: ${label(item)}`); });
  for (const [i, j] of pairs) {
    const b = board.items[i], a = app.items[j];
    const where = label(b);
    const moved = ["x", "y", "width", "height"].filter((axis) => Math.abs(b[axis] - a[axis]) > tolerancePx);
    if (moved.length) add("box", `${where}: ${moved.map((axis) => `${axis} ${Math.round(a[axis] * 10) / 10} (board ${Math.round(b[axis] * 10) / 10})`).join(", ")}`);
    if (textMode === "exact" && b.text !== a.text) add("text", `${where}: reads “${a.text}” (board “${b.text}”)`);
    const styled = Object.keys(b.style).filter((prop) => !ignoreStyle.includes(prop) && !sameStyle(prop, b.style[prop], a.style[prop]));
    if (styled.length) add("style", `${where}: ${styled.map((prop) => `${prop} ${a.style[prop]} (board ${b.style[prop]})`).join("; ")}`);
  }
  return differences;
}
