/**
 * Concrete hex colors for every built-in theme variant, mirroring the `$themes` SCSS map
 * in `globals.scss`. The CSS is the source of truth for what actually renders; this is a
 * JS-side mirror so components (theme settings, navbar theme picker) can paint swatches
 * without parsing CSS. Keep in sync with `globals.scss`'s `$themes` map by hand.
 */

export type ThemePaletteKey =
  | "genuine" | "genuine-light"
  | "dark" | "light"
  | "nord" | "gruvbox" | "rose"
  | "nord-light" | "gruvbox-light" | "rose-light"
  | "catppuccin" | "catppuccin-light" | "one" | "one-light"
  | "ayu" | "ayu-light"
  | "marginal" | "marginal-light";

export type ThemePalette = {
  key: ThemePaletteKey;
  name: string;
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  acc: string;
  dots: [string, string, string];
};

export const THEME_PALETTES: ThemePalette[] = [
  { key: "genuine", name: "genuine.dev", bg: "#06080d", surface: "#0a0d12", border: "#161a20", text: "#eceff2", muted: "#b6bbc2", acc: "#e79e6b", dots: ["#e79e6b", "#9e8fe9", "#5abf8d"] },
  { key: "genuine-light", name: "genuine.dev Light", bg: "#f5f7f9", surface: "#fcfdff", border: "#e0e3e7", text: "#11161d", muted: "#424850", acc: "#9b4805", dots: ["#9b4805", "#654abb", "#006f49"] },
  { key: "dark", name: "Dark", bg: "#0d0f12", surface: "#13161b", border: "#232830", text: "#e2e6ee", muted: "#6b7280", acc: "#00d4a4", dots: ["#00d4a4", "#60a5fa", "#a78bfa"] },
  { key: "light", name: "Light", bg: "#f6f7f9", surface: "#ffffff", border: "#e4e8ee", text: "#1a1e25", muted: "#5b6573", acc: "#008f6f", dots: ["#008f6f", "#2563eb", "#7c3aed"] },
  { key: "nord", name: "Nord", bg: "#2e3440", surface: "#3b4252", border: "#4c566a", text: "#eceff4", muted: "#a7b0c0", acc: "#88c0d0", dots: ["#88c0d0", "#81a1c1", "#b48ead"] },
  { key: "gruvbox", name: "Gruvbox", bg: "#282828", surface: "#32302f", border: "#504945", text: "#ebdbb2", muted: "#a89984", acc: "#fabd2f", dots: ["#fabd2f", "#83a598", "#fe8019"] },
  { key: "rose", name: "Rosé Pine", bg: "#191724", surface: "#1f1d2e", border: "#403d52", text: "#e0def4", muted: "#908caa", acc: "#ebbcba", dots: ["#ebbcba", "#c4a7e7", "#eb6f92"] },
  { key: "nord-light", name: "Nord Light", bg: "#eceff4", surface: "#e5e9f0", border: "#c2cad8", text: "#2e3440", muted: "#4c566a", acc: "#5e81ac", dots: ["#5e81ac", "#81a1c1", "#b48ead"] },
  { key: "gruvbox-light", name: "Gruvbox Light", bg: "#fbf1c7", surface: "#f2e5bc", border: "#d5c4a1", text: "#3c3836", muted: "#665c54", acc: "#b57614", dots: ["#b57614", "#076678", "#af3a03"] },
  { key: "rose-light", name: "Rosé Pine Dawn", bg: "#faf4ed", surface: "#fffaf3", border: "#dfdad9", text: "#575279", muted: "#797593", acc: "#d7827e", dots: ["#d7827e", "#907aa9", "#b4637a"] },
  { key: "catppuccin", name: "Catppuccin Mocha", bg: "#1e1e2e", surface: "#313244", border: "#585b70", text: "#cdd6f4", muted: "#a6adc8", acc: "#cba6f7", dots: ["#cba6f7", "#89b4fa", "#a6e3a1"] },
  { key: "catppuccin-light", name: "Catppuccin Latte", bg: "#eff1f5", surface: "#e6e9ef", border: "#ccd0da", text: "#4c4f69", muted: "#6c6f85", acc: "#8839ef", dots: ["#8839ef", "#1e66f5", "#40a02b"] },
  { key: "one", name: "One Dark", bg: "#282c34", surface: "#2c313a", border: "#3b4048", text: "#abb2bf", muted: "#828997", acc: "#61afef", dots: ["#61afef", "#c678dd", "#98c379"] },
  { key: "marginal", name: "Marginal", bg: "#0f0f13", surface: "#16161c", border: "#26262e", text: "#ececef", muted: "#8c8c96", acc: "#8b7bf0", dots: ["#8b7bf0", "#4fd1b8", "#e0a35c"] },
  { key: "marginal-light", name: "Marginal Light", bg: "#faf9fb", surface: "#ffffff", border: "#e6e4ec", text: "#17161c", muted: "#63616e", acc: "#5d4bd0", dots: ["#5d4bd0", "#0f8f79", "#a76516"] },
  { key: "one-light", name: "One Light", bg: "#fafafa", surface: "#ffffff", border: "#e1e1e1", text: "#383a42", muted: "#696c77", acc: "#4078f2", dots: ["#4078f2", "#a626a4", "#50a14f"] },
  { key: "ayu", name: "Ayu Dark", bg: "#0a0e14", surface: "#0d1017", border: "#1c212b", text: "#b3b1ad", muted: "#828c99", acc: "#e6b450", dots: ["#e6b450", "#59c2ff", "#d2a6ff"] },
  { key: "ayu-light", name: "Ayu Light", bg: "#fafafa", surface: "#ffffff", border: "#e7e8e9", text: "#5c6166", muted: "#787b80", acc: "#fa8d3e", dots: ["#fa8d3e", "#399ee6", "#a37acc"] },
];

export const PALETTE_BY_KEY: Record<string, ThemePalette> = Object.fromEntries(
  THEME_PALETTES.map((t) => [t.key, t]),
);
