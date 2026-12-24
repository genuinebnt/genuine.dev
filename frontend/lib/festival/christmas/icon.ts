import { round, type Icon } from "../icon";

export const christmasIcon: Icon = {
  colours: { light: ["#b3262f", "#1f7a46", "#bf8410", "#3a5f9c"], dark: ["#e65b60", "#5cb880", "#e6b85e", "#8ab0e6"] },
  foot: 31.7,
  shapes: [
    { d: "M20 5.5a2 2 0 1 1 1.9-2.6", line: "#c9a04e", width: 1.2 },
    { d: "M18 6h4a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1Z", fill: "#d9ac58" },
    { d: round(20, 20.5, 11), fill: "#c9474f" },
    { d: "M28.5 13.5A11 11 0 0 1 12 28.2A12 12 0 0 0 28.5 13.5Z", fill: "#8e2b35" },
    { d: "M9.4 18.5Q20 22.5 30.6 18.5M9.6 23.5Q20 27.5 30.4 23.5", line: "#fff3e2" },
    { d: "M20 21.6l1.5 2-1.5 2-1.5-2ZM14 20.8l1.3 1.9-1.3 1.9-1.3-1.9ZM26 20.8l1.3 1.9-1.3 1.9-1.3-1.9Z", fill: "#fff3e2" },
    { d: "M12.6 16.6Q13.8 13.6 16.6 12.6", line: "#f2b4b0", width: 1.5 },
  ],
};
