import { round, type Icon, type Shape } from "../icon";

export const winterIcon: Icon = [
  ...[0, 60, 120, 180, 240, 300].map((turn): Shape => ({ d: "M20 18V4M20 9.5L16.4 6.2M20 9.5L23.6 6.2M20 14L17.4 11.6M20 14L22.6 11.6", line: "#7fa8dc", width: 1.9, turn })),
  { d: round(20, 18, 2), fill: "#c4dbf6" },
];
