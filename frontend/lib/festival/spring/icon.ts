import { round, type Icon, type Shape } from "../icon";

export const springIcon: Icon = [
  ...[0, 72, 144, 216, 288].flatMap((turn): Shape[] => [
    { d: "M20 18C12.25 14.25 13.75 5.5 18.5 5.5L20 7.25L21.5 5.5C26.25 5.5 27.75 14.25 20 18Z", fill: "#eab0c4", turn },
    { d: "M20 17V12.2M18.9 17L17.9 13.2M21.1 17L22.1 13.2", line: "#b9627f", width: 0.8, turn },
  ]),
  { d: round(20, 18, 1.7), fill: "#c8607f" },
];
