import { round, type Icon, type Shape } from "../icon";

export const clockworkIcon: Icon = {
  colours: { light: ["#a07a10", "#2f4388", "#a8432f", "#2a8272"], dark: ["#dcb25a", "#8b9fe4", "#dd7e62", "#6cc4b0"] },
  foot: 33.2,
  shapes: [
    // A cog with a clock's face in it.
    ...Array.from({ length: 8 }, (_, i): Shape => ({ d: "M17.3 8L18 2.5h4L22.7 8Z", fill: "#b98a3c", turn: i * 45 })),
    { d: round(20, 18, 12), fill: "#b98a3c" },
    { d: round(20, 18, 8.6), fill: "#fbf3df", line: "#7a5820", width: 1 },
    { d: "M20 18V12.2M20 18L24.3 20.3", line: "#3a4a7c", width: 2 },
  ],
};
