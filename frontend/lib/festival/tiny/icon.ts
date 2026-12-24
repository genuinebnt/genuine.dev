import type { Icon } from "../icon";

export const tinyIcon: Icon = {
  colours: { light: ["#1f7350", "#b0672c", "#3c6ea8", "#b8304a"], dark: ["#5dbd8f", "#e6a266", "#7fb1e8", "#f0707e"] },
  foot: 34.8,
  shapes: [
    // A chip on its pins, with a light on in the middle.
    { d: "M4.5 10h31M4.5 18h31M4.5 26h31M12 2.6v31M20 2.6v31M28 2.6v31", line: "#d3a548", width: 2.4 },
    { d: "M10 5.5h20a2 2 0 0 1 2 2v21a2 2 0 0 1-2 2h-20a2 2 0 0 1-2-2v-21a2 2 0 0 1 2-2Z", fill: "#2c8a62" },
    { d: "M14.5 12h11v12h-11Z", fill: "#ffdc86" },
  ],
};
