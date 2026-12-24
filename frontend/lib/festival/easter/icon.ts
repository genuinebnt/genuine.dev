import { round, type Icon } from "../icon";

export const easterIcon: Icon = [
  { d: "M20 4.5C26 4.5 30 14 30 21S26 32.5 20 32.5S10 28 10 21S14 4.5 20 4.5Z", fill: "#8fb6dd" },
  { d: "M30 21C30 28 26 32.5 20 32.5C16 32.5 13.2 30.8 11.6 28C22 29.5 27.5 21 26.6 11C28.7 14 30 18 30 21Z", fill: "#6d97c2" },
  { d: "M10.8 16L14 12.8L17 16L20 12.8L23 16L26 12.8L29.2 16", line: "#fff3e2", width: 1.7 },
  { d: "M10.2 23.5Q20 27 29.8 23.5", line: "#f0c868", width: 2 },
  { d: round(14.5, 20, 1.3) + round(20, 20.8, 1.3) + round(25.5, 20, 1.3), fill: "#e88eaa" },
];
