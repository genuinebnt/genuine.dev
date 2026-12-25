import type { Icon } from "../icon";

export const megacityIcon: Icon = {
  colours: { light: ["#8a6a00", "#c23a2c", "#0f7d8f", "#6b50b8"], dark: ["#fce03c", "#ff6f5c", "#5ce4f2", "#ac90ff"] },
  foot: 32.6,
  shapes: [
    // A tower, and the cat that sits beside it and is just as high.
    { d: "M3 32.6V3.4L13 1V32.6Z", fill: "#3d5478" },
    { d: "M8 6.5V20", line: "#fce03c", width: 4 },
    { d: "M16.6 32.6C14.4 25 17.4 20.4 20 17.4C17 14 17 9.6 18 7L18.4 1.6L23 5.2H28L32.6 1.6L33 7C34 9.6 34 14 31 17.4C33.6 20.4 36.6 25 34.4 32.6Z", fill: "#22b4cc" },
    { d: "M34 30.4C39 30 38.6 24.6 36.4 22.4", line: "#22b4cc", width: 3 },
    { d: "M21.6 24.4h7.8M21 28.4h9", line: "#c9f7ff", width: 1.6 },
  ],
};
