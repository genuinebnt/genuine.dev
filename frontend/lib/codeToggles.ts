import { PHONE_QUERY } from "./phone";
import { codeLinesShown, codeWrapShown, readReadingPrefs, writeReadingPrefs } from "./siteExtras";

type Toggle = { label: string; name: string; shown: (phone: boolean) => boolean; flip: (phone: boolean) => void };

const TOGGLES: Toggle[] = [
  {
    label: "1 2 3",
    name: "Line numbers",
    shown: (phone) => codeLinesShown(readReadingPrefs().codeLines, phone),
    flip: (phone) => writeReadingPrefs({ codeLines: codeLinesShown(readReadingPrefs().codeLines, phone) ? "off" : "on" }),
  },
  {
    label: "Wrap",
    name: "Wrap long lines",
    shown: (phone) => codeWrapShown(readReadingPrefs().codeWrap, phone),
    flip: (phone) => writeReadingPrefs({ codeWrap: codeWrapShown(readReadingPrefs().codeWrap, phone) ? "off" : "on" }),
  },
];

/**
 * Puts a "1 2 3" and a "Wrap" button in every code block's header, before Copy (Refresh board 5, plan M61).
 * They change the reader's own setting for all code on the site, which the stylesheet reads from `html[data-code-*]`.
 * A block whose author turned line numbers off has no "1 2 3" to bring back. Returns the way to remove them.
 */
export function attachCodeToggles(root: HTMLElement): () => void {
  const phone = window.matchMedia(PHONE_QUERY);
  const buttons: { button: HTMLButtonElement; toggle: Toggle }[] = [];
  root.querySelectorAll<HTMLElement>(".cb").forEach((block) => {
    const copy = block.querySelector(".cb-h .cb-cp");
    if (!copy) return;
    for (const toggle of TOGGLES) {
      if (toggle.label === "1 2 3" && block.classList.contains("nolines")) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cb-cp cb-tg";
      button.textContent = toggle.label;
      button.setAttribute("aria-label", toggle.name);
      button.addEventListener("click", () => toggle.flip(phone.matches));
      copy.before(button);
      buttons.push({ button, toggle });
    }
  });
  const sync = () => buttons.forEach(({ button, toggle }) => button.setAttribute("aria-pressed", String(toggle.shown(phone.matches))));
  sync();
  window.addEventListener("reading-prefs-updated", sync);
  phone.addEventListener("change", sync);
  return () => {
    window.removeEventListener("reading-prefs-updated", sync);
    phone.removeEventListener("change", sync);
    buttons.forEach(({ button }) => button.remove());
  };
}
