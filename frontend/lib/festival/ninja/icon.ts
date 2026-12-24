import { round, type Icon, type Shape } from "../icon";

export const ninjaIcon: Icon = {
  colours: { light: ["#3d5288", "#c0392f", "#4f7d49", "#b87a0e"], dark: ["#8fa6de", "#ee6a5c", "#8cbd80", "#ecb75c"] },
  // Its lowest tip sticks in the gap between two squares.
  foot: 30.5,
  shapes: [
    // A throwing star.
    ...[0, 90, 180, 270].map((turn): Shape => ({ d: "M20 2L24.5 13.5L20 18L15.5 13.5Z", fill: "#8d98ae", line: "#5f6880", width: 1, turn })),
    ...[0, 90, 180, 270].map((turn): Shape => ({ d: "M20 2L24.5 13.5L20 18Z", fill: "#6a748a", turn })),
    { d: round(20, 18, 3.6), fill: "#d8483c" },
  ],
};
