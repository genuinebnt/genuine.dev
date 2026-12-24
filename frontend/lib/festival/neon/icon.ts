import type { Icon } from "../icon";

export const neonIcon: Icon = {
  colours: { light: ["#c42a7c", "#0f7f9a", "#4a3f96", "#5f7d12"], dark: ["#ff5fa8", "#5fe0f0", "#a38bff", "#c6ee5a"] },
  foot: 32,
  shapes: [
    // Towers by night, one with a lit sign.
    { d: "M25.5 0V5", line: "#8f82e0", width: 2 },
    { d: "M4 32V15h13.5V32Z", fill: "#7a6cd0" },
    { d: "M17.5 32V7L25.5 4L33.5 7V32Z", fill: "#5648a8" },
    { d: "M25.5 11V24", line: "#ff5fa8", width: 4.2 },
    { d: "M8.2 20v.1M13.4 20v.1M8.2 26v.1M13.4 26v.1", line: "#7fe9f5", width: 3.4 },
  ],
};
