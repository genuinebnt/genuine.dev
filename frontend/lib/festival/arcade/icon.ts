import type { Icon } from "../icon";

export const arcadeIcon: Icon = {
  colours: { light: ["#15836f", "#cc3a66", "#5a55b8", "#bd8600"], dark: ["#4fd3b8", "#f26d8f", "#9a94f0", "#f4cc5a"] },
  foot: 29.8,
  shapes: [
    // A gem in cells of 4.
    { d: "M12 6h16v4h4v4h4v4h-4v4h-4v4h-4v4h-8v-4h-4v-4h-4v-4h-4v-4h4v-4h4Z", fill: "#2f9e8f" },
    { d: "M12 10h8v4h-4v4h-8v-4h4Z", fill: "#a9f0dc" },
    { d: "M16 14h8v8h-4v4h-4v-4h-4v-4h4Z", fill: "#5cd0b8" },
    { d: "M28 14h4v4h-4v4h-4v4h-4v-4h4v-4h4Z", fill: "#1f7a70" },
  ],
};
