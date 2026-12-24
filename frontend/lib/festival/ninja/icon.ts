import { round, type Icon, type Shape } from "../icon";

export const ninjaIcon: Icon = [
  // A throwing star.
  ...[0, 90, 180, 270].map((turn): Shape => ({ d: "M20 2L24.5 13.5L20 18L15.5 13.5Z", fill: "#8d98ae", line: "#4a5266", width: 1, turn })),
  ...[0, 90, 180, 270].map((turn): Shape => ({ d: "M20 2L24.5 13.5L20 18Z", fill: "#6a748a", turn })),
  { d: round(20, 18, 3.4), fill: "#d8483c" },
  { d: round(20, 18, 1.3), fill: "#fbe6d8" },
];
