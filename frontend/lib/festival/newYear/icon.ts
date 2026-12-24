import { round, type Icon, type Shape } from "../icon";

export const newYearIcon: Icon = {
  colours: { light: ["#3a4fa0", "#bf860e", "#c2456a", "#1f8577"], dark: ["#8098ee", "#e9bf62", "#ea8c93", "#6cccb9"] },
  foot: 34.3,
  shapes: [
    ...Array.from({ length: 8 }, (_, i): Shape => (i % 2 ? { d: "M20 12V5.8", line: i % 4 === 1 ? "#5a7fd8" : "#d96a58", width: 2.8, turn: i * 45 } : { d: "M20 11V3.2", line: "#d0922a", width: 2.8, turn: i * 45 })),
    { d: round(20, 18, 3.2), fill: "#d0922a" },
  ],
};
