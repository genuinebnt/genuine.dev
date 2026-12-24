import type { Icon } from "../icon";

export const sliceIcon: Icon = {
  colours: { light: ["#c96510", "#2a7bb5", "#4f8a3a", "#c24a7e"], dark: ["#f6a052", "#6ab6ea", "#93c978", "#f290b8"] },
  foot: 31.6,
  shapes: [
    // The sun going down behind the sea.
    { d: "M8 21A12 12 0 0 1 32 21Z", fill: "#f2923c" },
    { d: "M20 2.5V5.5M6.8 7.8L8.9 9.9M33.2 7.8L31.1 9.9", line: "#f2923c", width: 2.2 },
    { d: "M4 24.3Q8 21.7 12 24.3T20 24.3T28 24.3T36 24.3M7 29.3Q11 26.7 15 29.3T23 29.3T31 29.3", line: "#3f8fc4", width: 2.4 },
  ],
};
