import { round, type Icon, type Shape } from "../icon";

export const springIcon: Icon = {
  colours: { light: ["#cf4f80", "#578538", "#8558b8", "#2a86b4"], dark: ["#f59cbc", "#9cc877", "#bd98f0", "#7cc8ec"] },
  foot: 31.1,
  shapes: [
    ...[0, 72, 144, 216, 288].flatMap((turn): Shape[] => [
      { d: "M20 18C12.25 14.25 13.75 5.5 18.5 5.5L20 7.25L21.5 5.5C26.25 5.5 27.75 14.25 20 18Z", fill: "#e88fb2", turn },
      { d: "M20 17V12.5", line: "#b0456e", width: 1.4, turn },
    ]),
    { d: round(20, 18, 2.2), fill: "#ffe08a" },
  ],
};
