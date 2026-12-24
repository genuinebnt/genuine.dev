import type { Icon } from "../icon";

export const skyIcon: Icon = {
  colours: { light: ["#3a6fb0", "#c76f1c", "#4a8a58", "#b5508e"], dark: ["#86b4ea", "#f0b474", "#86c795", "#eb9ccb"] },
  foot: 33.2,
  shapes: [
    // A tower standing out of a cloud.
    { d: "M12 26V11L17 1.5L22 11V26Z", fill: "#3f72b4" },
    { d: "M17 11v5", line: "#ffe9a0", width: 3 },
    { d: "M8 32a4.6 4.6 0 0 1 .4-9.2a6 6 0 0 1 9.6-2a7 7 0 0 1 12.6 2.4a4.5 4.5 0 0 1 1.4 8.8Z", fill: "#eaf3fd", line: "#6f96c4", width: 2.2 },
  ],
};
