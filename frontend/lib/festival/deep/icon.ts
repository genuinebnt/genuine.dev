import { round, type Icon } from "../icon";

export const deepIcon: Icon = {
  colours: { light: ["#1f7486", "#c65846", "#6a5fae", "#a87a1c"], dark: ["#63cbd4", "#f08f7c", "#a99cf0", "#e8c67a"] },
  foot: 29.5,
  shapes: [
    // A clown fish, and one bubble.
    { d: "M24 19L35 11V28.5Z", fill: "#e8743c" },
    { d: "M4 19.5C8 10 21 8 28.5 19.5C21 31 8 29 4 19.5Z", fill: "#f28a4a" },
    { d: "M15.4 13.2Q18.2 19.5 15.4 25.8", line: "#fff4e4", width: 3.2 },
    { d: round(9.8, 17.4, 1.7), fill: "#2a3350" },
    { d: round(7, 6.5, 2.4), line: "#4fb4c4", width: 1.9 },
  ],
};
