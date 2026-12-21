import { useSyncExternalStore } from "react";

/**
 * Which cards the admin home (the Library) shows, kept per device class in this browser (board 29, M295): a phone wants
 * fewer cards than a desktop. What a device hides is stored, so a card added later shows until it is hidden.
 */
export const ADMIN_HOME_KEY = "adminHomeCards";

export const HOME_DEVICES = ["phone", "desktop"] as const;
export type HomeDevice = (typeof HOME_DEVICES)[number];

export const HOME_CARDS = [
  { key: "insights", label: "Insights strip", help: "What the checks point out: stale drafts, posts without a cover, links to fix.", devices: ["phone", "desktop"] },
  { key: "numbers", label: "Numbers", help: "Published, drafts, scheduled and views over 30 days, above the list.", devices: ["desktop"] },
  { key: "week", label: "This week", help: "What is scheduled and what changed in the last seven days.", devices: ["phone"] },
  { key: "suggestion", label: "Suggestion", help: "The one next step the assistant would take, when it has one.", devices: ["phone", "desktop"] },
] as const satisfies readonly { key: string; label: string; help: string; devices: readonly HomeDevice[] }[];
export type HomeCard = (typeof HOME_CARDS)[number]["key"];

/** The cards each device class hides. */
export type AdminHomePrefs = Record<HomeDevice, HomeCard[]>;

/** The cards drawn on a device class. */
export const cardsFor = (device: HomeDevice) => HOME_CARDS.filter((card) => (card.devices as readonly HomeDevice[]).includes(device));

export function parseAdminHome(raw: string | null): AdminHomePrefs {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") stored = parsed as Record<string, unknown>;
  } catch {
    // An unreadable value is the same as none.
  }
  const hidden = (device: HomeDevice): HomeCard[] => {
    const list = stored[device];
    return Array.isArray(list) ? cardsFor(device).map((card) => card.key).filter((key) => list.includes(key)) : [];
  };
  return { phone: hidden("phone"), desktop: hidden("desktop") };
}

const CHANGED = "adminhomechange";

function readRaw(): string | null {
  try {
    return localStorage.getItem(ADMIN_HOME_KEY);
  } catch {
    return null;
  }
}

export function writeAdminHome(device: HomeDevice, card: HomeCard, shown: boolean) {
  const current = parseAdminHome(readRaw());
  const rest = current[device].filter((key) => key !== card);
  const next: AdminHomePrefs = { ...current, [device]: shown ? rest : [...rest, card] };
  try {
    localStorage.setItem(ADMIN_HOME_KEY, JSON.stringify(next));
  } catch {
    // Storage refused: the choice lasts until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}

/** The stored string is the snapshot, so React sees the same value until a choice changes. */
export function useAdminHome(): AdminHomePrefs {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return parseAdminHome(raw);
}

/** Whether `card` is drawn on `device`. */
export const showsCard = (prefs: AdminHomePrefs, device: HomeDevice, card: HomeCard) => !prefs[device].includes(card);
