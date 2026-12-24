import { round, type Icon, type Shape } from "../icon";

export const newYearIcon: Icon = [
  ...Array.from({ length: 12 }, (_, i): Shape => ({ d: i % 2 ? "M20 11.5V7" : "M20 10V3", line: ["#e8bd68", "#d98a78", "#7f9fd8"][i % 3], width: 2.2, turn: i * 30 })),
  { d: round(20, 18, 3), fill: "#e8bd68" },
];
