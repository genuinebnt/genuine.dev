/**
 * Finds what stays open when someone presses beside it, and what stays behind when the page scrolls. `watchPopups` runs in the page: `begin` notes what floats before
 * a press, `opened` names what the press brought up over the page, `beside` finds a point of the page next to it, and
 * `stillOpen` says whether it is there after a press on that point. `leftBehind` scrolls the page under what hangs from the pressed control.
 */

/** What is meant to stay while the page beside it is used, each with its reason. A new one says so itself with `data-stays-open`. */
const STAYS = [
  ".k-toasts, .k-tip, .tip", // come and go by themselves
  ".ag-dock, .fl-frame", // the assistant and other windows someone works beside
  ".ag-hl, .ag-ctx, .ed-msh", // side panels: the Assistant page's columns and the editor's panel on a phone
  ".ed-aicard", // a suggestion that waits for an answer
  ".dock, .rdr-bar", // the phone's bars, which come and go with the scrolling
  "[data-stays-open]",
];

function watchPopups(stays) {
  const shown = (element) => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && element.getClientRects().length > 0;
  const CONTROL = "a, button, input, textarea, select, label, summary, iframe, video, [role=button], [role=tab], [role=option], [role^=menuitem], [role=slider], [role=separator], [tabindex]:not([tabindex='-1'])";
  /** Over the page rather than in it. A sticky bar is part of the page. */
  const floats = (element) => ["fixed", "absolute"].includes(getComputedStyle(element).position);
  const floating = () => [...document.body.querySelectorAll("*")].filter((element) => !element.closest("svg *") && shown(element) && floats(element));
  const place = (element) => {
    const path = [];
    for (let node = element; node && node !== document.body && path.length < 2; node = node.parentElement) path.unshift(node.tagName.toLowerCase() + [...node.classList].filter((name) => !/^(on|open|up|k-leaving)$/.test(name)).slice(0, 2).map((name) => `.${name}`).join(""));
    return path.join(" > ");
  };
  const area = (element) => {
    const { width, height } = element.getBoundingClientRect();
    return width * height;
  };
  const coversPage = (element) => area(element) > 0.9 * innerWidth * innerHeight;
  const FINGER = 14;
  let before = new Set();
  let page = new Set();
  let popups = [];
  /** The control that was pressed since `begin`. */
  let pressed = null;
  addEventListener("click", ({ target }) => (pressed = target instanceof Element ? target.closest("[aria-expanded], button, [role=button]") : null), true);
  return Object.assign(window, {
    popupWatch: {
      begin() {
        before = new Set(floating());
        page = new Set(document.body.querySelectorAll("*"));
        pressed = null;
      },
      opened() {
        const fresh = floating().filter((element) => !before.has(element) && !element.closest(stays) && element.getAttribute("aria-hidden") !== "true");
        // A popup says what it is, or its button says that it opened something; a card or a drawing that came with new content does neither.
        const POPUP = "[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [popover], .k-menu, .ed-pop";
        // A toolbar over what is selected goes with the selection; a menu in it is a popup of its own.
        const isSelectionBar = (element) => element.matches("[role=toolbar], :has(> [role=toolbar])");
        const isPopup = (element) => element.matches(POPUP) || (!isSelectionBar(element) && page.has(element.parentElement) && pressed?.isConnected && pressed.getAttribute("aria-expanded") === "true") || (coversPage(element) && element.querySelector(POPUP) !== null);
        popups = fresh.filter((element) => !fresh.some((other) => other !== element && !isSelectionBar(other) && other.contains(element)) && area(element) > 6000 && element.textContent.trim() !== "" && isPopup(element));
        return popups.map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { place: place(element), text: element.textContent.trim().replace(/\s+/g, " ").slice(0, 60), box: { x: x + scrollX, y: y + scrollY, width, height } };
        });
      },
      /** A point of the plain page beside every popup, or of the scrim a dialog lies on; null when there is none. */
      beside() {
        for (const [across, down] of [[0.5, 0.5], [0.5, 0.75], [0.3, 0.6], [0.7, 0.6], [0.5, 0.3], [0.2, 0.8], [0.8, 0.8], [0.15, 0.4], [0.85, 0.4], [0.5, 0.95], [0.03, 0.5], [0.97, 0.5], [0.5, 0.12], [0.5, 0.04], [0.25, 0.2], [0.75, 0.2], [0.03, 0.95], [0.97, 0.95]]) {
          const at = { x: Math.round(innerWidth * across), y: Math.round(innerHeight * down) };
          const hit = document.elementFromPoint(at.x, at.y);
          if (!hit || hit.closest(CONTROL) || hit.closest(stays)) continue;
          // A press on the bar a menu hangs from is not beside the menu.
          if (popups.some((element) => element.closest("[role=toolbar]")?.contains(hit))) continue;
          const popup = popups.find((element) => element.contains(hit));
          const onScrim = coversPage(hit) && !hit.closest("[role=dialog], [role=alertdialog]");
          if (popup && !onScrim) continue;
          // A finger that lands a few pixels from a button is taken for a press on that button.
          const near = [[-FINGER, 0], [FINGER, 0], [0, -FINGER], [0, FINGER]].map(([x, y]) => document.elementFromPoint(at.x + x, at.y + y)).filter(Boolean);
          if (near.every((element) => element === hit || (!onScrim && !element.closest(CONTROL) && !popups.some((popup) => popup.contains(element))))) return at;
        }
        return null;
      },
      /** What is there a moment later: a sheet on its way out, or a busy machine, gets the time it needs. */
      async stillOpen() {
        const open = () => popups.filter((element) => element.isConnected && shown(element) && floats(element) && !element.closest(".k-leaving"));
        for (const limit = performance.now() + 1500; open().length > 0 && performance.now() < limit; ) await new Promise((done) => setTimeout(done, 50));
        return open().map(place);
      },
      /** What hangs from the pressed control and no longer does once the page has scrolled a little. The page is put back after. */
      async leftBehind() {
        const HANGS_WITHIN = 24;
        const SCROLLED = 60;
        const box = (element) => element.getBoundingClientRect();
        const hangs = (element) => {
          const [a, b] = [box(element), box(pressed)];
          return Math.max(a.top - b.bottom, b.top - a.bottom, a.left - b.right, b.left - a.right) <= HANGS_WITHIN;
        };
        // Over a page that is dimmed or covered nothing hangs from a control: a dialog, a sheet, a phone's calendar.
        const covered = floating().some((element) => !before.has(element) && coversPage(element));
        if (!pressed?.isConnected || covered) return [];
        const hanging = popups.filter((element) => element.isConnected && !coversPage(element) && !element.parentElement?.closest("[role=dialog], [role=alertdialog]") && hangs(element));
        if (hanging.length === 0) return [];
        const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))));
        const scrolls = (element) => element.scrollHeight - element.clientHeight > SCROLLED && /auto|scroll/.test(getComputedStyle(element).overflowY);
        let scroller = pressed.parentElement;
        while (scroller && !scrolls(scroller)) scroller = scroller.parentElement;
        scroller ??= document.scrollingElement;
        const from = scroller.scrollTop;
        /** How far the element's top is from the control's, and the space between their edges, under or over the control. */
        const offsets = (element) => {
          const [a, b] = [box(element), box(pressed)];
          return [a.top - b.top, Math.min(Math.abs(a.top - b.bottom), Math.abs(b.top - a.bottom))];
        };
        const atFirst = hanging.map(offsets);
        const down = scroller.scrollHeight - scroller.clientHeight - from >= SCROLLED;
        scroller.scrollTo({ top: from + (down ? SCROLLED : -SCROLLED), behavior: "instant" });
        await frames();
        // A menu that turns to its button's other side, where there is room now, keeps the space and still belongs to it.
        const wentAlong = (element, at) => offsets(element).some((offset, which) => Math.abs(offset - atFirst[at][which]) <= 2);
        const left = hanging.filter((element, at) => element.isConnected && shown(element) && pressed.isConnected && !wentAlong(element, at));
        scroller.scrollTo({ top: from, behavior: "instant" });
        await frames();
        return left.map(place);
      },
    },
  });
}

export const armPopups = (context) => context.addInitScript(watchPopups, STAYS.join(", "));
export const beginPopups = (page) => page.evaluate(() => window.popupWatch.begin());
export const openedPopups = (page) => page.evaluate(() => window.popupWatch.opened());
/**
 * Presses beside what is open, and says whether there was a place for it and the press went through. On an element, not
 * with `page.mouse`: a click of Playwright's that timed out leaves a guard on the page that swallows a raw press.
 */
export async function pressBeside(page, touch) {
  const at = await page.evaluate(() => window.popupWatch.beside());
  if (!at) return false;
  const under = (await page.evaluateHandle(({ x, y }) => document.elementFromPoint(x, y), at)).asElement();
  const box = await under?.boundingBox();
  if (!box) return false;
  const options = { position: { x: at.x - box.x, y: at.y - box.y }, timeout: 5000 };
  return (touch ? under.tap(options) : under.click(options)).then(() => true, () => false);
}
export const leftBehind = (page) => page.evaluate(() => window.popupWatch.leftBehind());
export const stillOpen = (page) => page.evaluate(() => window.popupWatch.stillOpen());
