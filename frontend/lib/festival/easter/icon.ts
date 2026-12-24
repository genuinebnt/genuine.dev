import type { Icon } from "../icon";

export const easterIcon: Icon = {
  colours: { light: ["#3f78b8", "#b78a00", "#c65b8c", "#4f8a34"], dark: ["#8fbbeb", "#f4d65e", "#f0a0c2", "#8fce86"] },
  foot: 32.5,
  shapes: [
    { d: "M20 4C26.4 4 30.5 14 30.5 21S26.3 32.5 20 32.5S9.5 28 9.5 21S13.6 4 20 4Z", fill: "#5aa2e6" },
    { d: "M10.4 15.5L14 12L17 15.5L20 12L23 15.5L26 12L29.6 15.5", line: "#fff6e6", width: 2.4 },
    { d: "M9.8 22.6Q20 26.4 30.2 22.6", line: "#ffd34d", width: 3.6 },
  ],
};
