import { round, type Icon } from "../icon";

export const lunarNewYearIcon: Icon = {
  colours: { light: ["#c0272d", "#c08600", "#1f7a63", "#7a4a8c"], dark: ["#ec5a52", "#ecc05e", "#58b596", "#c39ad6"] },
  foot: 35,
  shapes: [
    { d: "M20 1.5V5M20 27V34", line: "#d9a63c", width: 2.6 },
    { d: round(20, 16, 13, 9), fill: "#d9382f" },
    { d: "M20 7.5V24.5M14.6 8.6C11.6 12.8 11.6 19.2 14.6 23.4M25.4 8.6C28.4 12.8 28.4 19.2 25.4 23.4", line: "#f2a23c", width: 1.4 },
    { d: "M14 6.2h12M14 25.8h12", line: "#e0ac3e", width: 3.4 },
  ],
};
