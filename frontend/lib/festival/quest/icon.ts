import type { Icon } from "../icon";

export const questIcon: Icon = {
  colours: { light: ["#2f63a0", "#9a7322", "#3f7048", "#a83a32"], dark: ["#7aaee6", "#dcb768", "#82b78c", "#ea8474"] },
  foot: 33.3,
  shapes: [
    // A shield with a sword before it.
    { d: "M8 7.5Q14 7.5 20 4Q26 7.5 32 7.5Q33 24 20 32.5Q7 24 8 7.5Z", fill: "#3f6fa8", line: "#c9a35a", width: 2 },
    { d: "M20 6V30.5Q9.5 23.5 9.7 9Q15 8.5 20 6Z", fill: "#5a8ac2" },
    { d: "M18.7 9.5L20 7.5L21.3 9.5V22H18.7Z", fill: "#f2f4f8" },
    { d: "M14.5 22h11M20 22V27.5", line: "#e2bd6e", width: 2.4 },
  ],
};
