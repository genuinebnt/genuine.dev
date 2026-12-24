import { round, type Icon } from "../icon";

export const spaceIcon: Icon = {
  colours: { light: ["#4c50b4", "#bd8212", "#b0455e", "#1c8296"], dark: ["#939af0", "#efc97c", "#e6809a", "#66c8dc"] },
  foot: 29.5,
  shapes: [
    // A planet with a ring round it.
    { d: "M5.5 25.5C2 20 34 5 35.5 10.5", line: "#e0b870", width: 2.6 },
    { d: round(20, 18, 10.5), fill: "#7a86d8" },
    { d: "M10.5 14Q19 17.5 29.3 13.2M9.7 19.5Q20 23.5 30.3 18.6", line: "#a5aef0", width: 2 },
    { d: "M29 11.5A10.5 10.5 0 0 1 14 26.6A12.5 12.5 0 0 0 29 11.5Z", fill: "#5862b4" },
    { d: "M35.5 10.5C37 16 9 31.5 5.5 25.5", line: "#f0cc88", width: 2.6 },
  ],
};
