/**
 * What is written around a toy inside its sealed page: the site's look, and the few lines of script that talk to the page outside. All of it is
 * text, because it runs in the frame and not here.
 */

/** The names a toy may use for colours and letters, so it wears the page's theme. */
export const LOOK_NAMES = [
  "--bg", "--panel", "--raise", "--line", "--line2", "--fg", "--mut", "--dim", "--acc", "--acc-bg", "--on-acc", "--fnc", "--fnc-bg", "--vio", "--vio-bg",
  "--grn", "--grn-bg", "--warn", "--warn-bg", "--bad", "--bad-bg", "--mono", "--sans",
] as const;

/** The site's plain parts, so a toy writes none of them: words, buttons, a group of choices (`.seg`), sliders and fields. */
const PARTS = `
*,*::before,*::after{box-sizing:border-box}
html{background:var(--bg);color:var(--fg);-webkit-text-size-adjust:100%;scrollbar-width:none}
body{margin:0;padding:20px;font:400 16px/1.5 var(--sans);overflow-wrap:break-word}
@media (max-width:420px){body{padding:16px 14px}}
:where(p,ol,ul,h2,h3,h4,figure){margin:0}:where(ol,ul){padding:0;list-style:none}
:where(body>:not(style,script)~*){margin-top:14px}
:where(h2,h3,h4){font-size:16px;line-height:1.35}
:where(svg,canvas,img){display:block;max-width:100%;height:auto}
:where(code){font-family:var(--mono)}
button{min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:inherit;font:600 14.5px/1.25 var(--sans);text-align:center;cursor:pointer}
button:hover{background:var(--raise)}
button[aria-pressed=true]{background:var(--acc-bg);border-color:var(--acc)}
button.go{background:var(--acc);border-color:var(--acc);color:var(--on-acc)}
button:disabled{opacity:.45;cursor:default}
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;padding:3px;border:1px solid var(--line);border-radius:11px;background:var(--panel)}
.seg button{min-height:38px;padding:0 8px;border:0;border-radius:8px;background:none;color:var(--mut);font-size:13px;font-family:var(--mono)}
.seg button[aria-pressed=true]{background:var(--raise);color:var(--fg);box-shadow:0 0 0 1px var(--line)}
input:not([type=range],[type=checkbox],[type=radio]){min-height:44px;width:100%;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:inherit;font:400 16px var(--sans)}
input[type=range]{appearance:none;width:100%;height:44px;margin:0;background:linear-gradient(var(--line2),var(--line2)) center/100% 4px no-repeat;cursor:pointer}
input[type=range]::-webkit-slider-thumb{appearance:none;width:22px;height:22px;border:3px solid var(--bg);border-radius:50%;background:var(--acc);box-shadow:0 0 0 1px var(--acc)}
input[type=range]::-moz-range-thumb{width:16px;height:16px;border:3px solid var(--bg);border-radius:50%;background:var(--acc);box-shadow:0 0 0 1px var(--acc)}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
html[data-still] *,html[data-still] *::before,html[data-still] *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
`;

/** Says how tall the toy is and what went wrong in it, and takes a new look or "no animation" while it runs. */
const TALK = `
(() => {
  const root = document.documentElement;
  const say = (message) => parent.postMessage(message, "*");
  addEventListener("error", (event) => say({ toy: "error", message: String(event.message).replace(/^Uncaught (Error: )?/, "") }));
  addEventListener("unhandledrejection", (event) => say({ toy: "error", message: String(event.reason?.message ?? event.reason) }));
  addEventListener("securitypolicyviolation", (event) => say({ toy: "asked", address: String(event.blockedURI || event.violatedDirective) }));

  // The reader's choice on this site counts as much as the device's, and a toy asks only for the device's.
  const onDevice = matchMedia.bind(window);
  const listeners = new Set();
  window.matchMedia = (query) => {
    if (!/prefers-reduced-motion/.test(query)) return onDevice(query);
    const wantsStill = !/no-preference/.test(query);
    return {
      media: query,
      get matches() { return ("still" in root.dataset) === wantsStill; },
      addEventListener: (_, listener) => listeners.add(listener),
      removeEventListener: (_, listener) => listeners.delete(listener),
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    };
  };

  addEventListener("message", (event) => {
    if (event.source !== parent || typeof event.data?.look !== "string") return;
    document.getElementById("look").textContent = event.data.look;
    if (("still" in root.dataset) === event.data.still) return;
    root.toggleAttribute("data-still", event.data.still);
    for (const listener of listeners) listener(new Event("change"));
  });

  // Called at every turn of a loop where the source was given it (\`loops.ts\`): a loop that holds the page this long has no end.
  let since = 0;
  window.$turn = () => {
    if (!since) {
      since = performance.now();
      setTimeout(() => { since = 0; });
    } else if (performance.now() - since > 1500) throw new Error("a loop in it has no end");
    return true;
  };

  addEventListener("load", () => {
    new ResizeObserver(() => say({ toy: "size", height: Math.ceil(root.getBoundingClientRect().height) })).observe(root);
    say({ toy: "open" });
  });
})();
`;

/**
 * Tries the toy the way a careful reader would and says what it found (`Tried` in `trial.ts`). It stands before the toy, because it counts
 * what the toy does from its first line. A toy could fool it; it is there to find mistakes, and the policy is what keeps the reader safe.
 */
const TRIAL = `
(() => {
  const CAN_FOCUS = "button,a[href],input,select,textarea,summary,[tabindex]:not([tabindex='-1'])";
  const NATIVE = "button,a[href],input,select,textarea,summary";
  const PRESSES = new Set(["click", "dblclick", "mousedown", "pointerdown", "touchstart"]);
  const pressed = new Set();
  let hearsKeys = false;
  let failed = false;
  addEventListener("error", () => { failed = true; });
  let frames = 0;
  let changes = 0;
  // A toy that puts the focus back after it drew itself again may not do so before anyone has pressed anything.
  HTMLElement.prototype.focus = () => {};
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const listen = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (PRESSES.has(type) && this instanceof Element) pressed.add(this);
    if (/^key/.test(type)) hearsKeys = true;
    return listen.call(this, type, ...rest);
  };
  // A frame out of sight is given no animation frames, so they are counted on a clock.
  window.requestAnimationFrame = (draw) => setTimeout(() => { frames += 1; draw(performance.now()); }, 16);
  window.cancelAnimationFrame = clearTimeout;

  const nameOf = (element) => {
    const words = (element.getAttribute("aria-label") || element.textContent || element.id || element.className.baseVal || element.className || "").trim().replace(/\\s+/g, " ").slice(0, 40);
    return "<" + element.localName + ">" + (words ? ' "' + words + '"' : "");
  };
  const seen = (element) => element.isConnected && element.getClientRects().length > 0;
  const controls = () => [...document.querySelectorAll(NATIVE + ",[tabindex]")].filter((control) => seen(control) && !control.disabled);

  const tooWide = () => {
    const over = document.documentElement.scrollWidth - innerWidth;
    if (over <= 0) return null;
    const widest = [...document.body.querySelectorAll("*")].filter((each) => each.getBoundingClientRect().right > innerWidth + 0.5).at(-1);
    return { by: over, what: widest ? nameOf(widest) : "" };
  };

  const unreachable = () => {
    const asks = [...pressed, ...document.querySelectorAll("[onclick],[onpointerdown],[onmousedown]")].filter((each) => seen(each) && each !== document.body && each !== document.documentElement);
    for (const each of asks) {
      if (each.closest(NATIVE) || each.querySelector(CAN_FOCUS)) continue;
      if (!each.closest(CAN_FOCUS)) return nameOf(each) + " can only be pressed with a pointer";
      if (!hearsKeys) return nameOf(each) + " takes the focus but no key";
    }
    return controls().length > 0 ? null : "There is nothing in it to press";
  };

  const use = (control) => {
    if (control.localName === "a") return;
    if (control.matches("input[type=range],input[type=number]")) {
      control.value = control.dataset.tried ? control.min || 0 : control.max || 10;
      control.dataset.tried = "yes";
    } else if (control.localName === "select") {
      control.selectedIndex = (control.selectedIndex + 1) % Math.max(1, control.options.length);
    } else return control.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
  };

  addEventListener("load", async () => {
    await wait(400);
    let wide = tooWide();
    const watch = new MutationObserver((records) => { changes += records.length; });
    watch.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    frames = 0;
    await wait(900);
    const moves = frames > 3 || changes > 1 || document.getAnimations().some((animation) => animation.playState === "running");
    watch.disconnect();
    const reach = unreachable();
    for (let press = 0; press < 30 && !failed; press += 1) {
      const now = controls();
      if (now.length === 0) break;
      use(now[press % now.length]);
      await wait(20);
    }
    await wait(200);
    wide ??= tooWide();
    parent.postMessage({ toy: "tried", wide, moves, reach: reach ?? unreachable() }, "*");
  });
})();
`;

/** How the page looks now, as the style sheet of a toy. */
export function lookOf(element: Element): string {
  const style = getComputedStyle(element);
  const names = LOOK_NAMES.map((name) => `${name}:${style.getPropertyValue(name).trim()}`).filter((line) => !line.endsWith(":"));
  return `:root{color-scheme:${style.colorScheme === "light" ? "light" : "dark"};${names.join(";")}}`;
}

export type Around = { look: string; still: boolean; /** Tried before it is offered, and not shown. */ trial?: boolean };

/** The whole document a sealed page writes for one toy. */
export function toyDocument(source: string, { look, still, trial = false }: Around): string {
  // A `<` in a value would end the style element early.
  const safeLook = look.replace(/</g, "");
  return `<!doctype html><html lang="en"${still ? " data-still" : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style id="look">${safeLook}</style><style>${PARTS}</style><script>${TALK}${trial ? TRIAL : ""}</script></head><body>${source}</body></html>`;
}
