import { round, type Icon } from "../icon";

export const halloweenIcon: Icon = {
  colours: { light: ["#c85f10", "#5c3b8e", "#4c6614", "#b02f3c"], dark: ["#f08c3c", "#a486de", "#a3c25a", "#ee5f7e"] },
  foot: 31.8,
  shapes: [
    { d: "M19 11C19.5 8 18.5 6.5 16.5 5.5L19 4C22 5.5 22 8.5 21.6 11Z", fill: "#7c8e58" },
    { d: round(13, 21.5, 7, 9.5) + round(27, 21.5, 7, 9.5), fill: "#b8622e" },
    { d: round(20, 21.5, 8, 10.5), fill: "#d27a3e" },
    { d: "M13 19.5L15.5 15L18 19.5ZM22 19.5L24.5 15L27 19.5ZM19 22.5L20 20.5L21 22.5Z", fill: "#ffd58a" },
    { d: "M10.5 23Q20 28 29.5 23Q28 29.5 20 30Q12 29.5 10.5 23Z", fill: "#ffd58a" },
    { d: "M16 25.7h2.4v2.3H16ZM22.5 28h2.4v2.3h-2.4Z", fill: "#c26a33" },
  ],
};
