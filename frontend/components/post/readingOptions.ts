import type { ReadingPrefs } from "../../lib/siteExtras";

/** The face names are drawn in stand-in faces so opening Aa fetches nothing: Source Serif and Atkinson load only when picked (M345). */
export const FONTS: { id: ReadingPrefs["fontFamily"]; label: string; face: string; caption: string; tracking?: string }[] = [
  { id: "sans", label: "Sans", face: "var(--site-sans)", caption: "Site font" },
  { id: "serif", label: "Serif", face: "Georgia, serif", caption: "Source Serif" },
  { id: "mono", label: "Mono", face: "var(--mono)", caption: "JetBrains" },
  { id: "clear", label: "Clear", face: "Verdana, sans-serif", caption: "Atkinson Hyperlegible", tracking: ".04em" },
];

export const LINES: { id: ReadingPrefs["lineSpacing"]; label: string }[] = [
  { id: "compact", label: "Tight" },
  { id: "default", label: "Normal" },
  { id: "relaxed", label: "Airy" },
];
