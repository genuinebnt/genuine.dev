/**
 * Where things are in the admin, by name: its pages, the sections of Settings, the single settings in them and the blocks the `/`
 * menu inserts. Read from the lists that draw those screens and written to a file the backend embeds, so when the owner asks
 * "where do I change that?" the assistant answers from what is on the screens (docs/AGENT-COMPANION.md §4.4).
 */

import { SLASH_ITEMS } from "../editor/blocks";
import { AUTHOR_PAGES, SETTINGS_ALIASES } from "../search/commands";
import { SETTING_ENTRIES } from "./settingsEntries";
import { SETTINGS_SECTIONS } from "./settingsSections";

/** `at` is an address, or for a block how it is inserted. `words` are what people also call it. */
export type Place = { kind: "page" | "settings" | "setting" | "block"; name: string; about: string; at: string; words: string };

export function places(): Place[] {
  const titles = new Map(SETTINGS_SECTIONS.map((section) => [section.id, section.title]));
  return [
    ...AUTHOR_PAGES.map(([name, at, words]): Place => ({ kind: "page", name, about: "", at, words: words.join(" ") })),
    ...SETTINGS_SECTIONS.map((section): Place => ({
      kind: "settings",
      name: section.title,
      about: section.why,
      at: `/admin/settings/${section.id}`,
      words: (SETTINGS_ALIASES[section.id] ?? []).join(" "),
    })),
    ...SETTING_ENTRIES.map((entry): Place => ({
      kind: "setting",
      name: entry.label,
      about: `in Settings, ${titles.get(entry.section)}`,
      at: `/admin/settings/${entry.section}#set-${entry.id}`,
      words: "",
    })),
    ...SLASH_ITEMS.map((item): Place => ({ kind: "block", name: item.label, about: item.hint, at: "the / menu of the editor", words: item.keywords })),
  ];
}
