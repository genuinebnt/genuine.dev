import type { Icon } from "../icon";

export const libraryIcon: Icon = {
  colours: { light: ["#8c3640", "#256a6c", "#9c6a1a", "#4a5a9c"], dark: ["#d57680", "#62b4b4", "#e0ae5c", "#98a6e6"] },
  foot: 32,
  shapes: [
    // Three books on a shelf, one leaning.
    { d: "M6 7h8.5V29H6Z", fill: "#b8485a" },
    { d: "M15.8 3.5h8V29h-8Z", fill: "#2f9090" },
    { d: "M24.6 10.4L31.6 8L37.4 26.4L30.6 28.8Z", fill: "#e0a03c" },
    { d: "M6 12.5h8.5M15.8 9.5h8", line: "#f8ead0", width: 2.2 },
    { d: "M4 30.5H37", line: "#bd8a50", width: 3 },
  ],
};
