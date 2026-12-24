import type { Icon } from "../icon";

export const overgrownIcon: Icon = {
  colours: { light: ["#4b8a34", "#a23a22", "#4a7296", "#b08200"], dark: ["#8cc868", "#ea8062", "#8fb6dc", "#ecc85c"] },
  foot: 32.8,
  shapes: [
    // A seedling coming up through the street.
    { d: "M20 28C20 22 19.5 18 20 13", line: "#4f8a3c", width: 2.6 },
    { d: "M20 17.5C10 18 6 12 6.5 5C15 5 20.5 9 20 17.5Z", fill: "#6fae4e" },
    { d: "M20 13.5C20 6.5 25 2.5 33.5 3.5C33.5 11 28.5 15 20 13.5Z", fill: "#8cc460" },
    { d: "M9.5 7.5Q15.5 10.5 20 17.5M30.5 6Q24.5 8 20 13.5", line: "#4f8a3c", width: 1.2 },
    { d: "M4 28.5h12.5l2-2 2.5 2.5 2-1.5 1.5 1H36v4.5H4Z", fill: "#7d8590" },
  ],
};
