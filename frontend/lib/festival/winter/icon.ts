import type { Icon, Shape } from "../icon";

export const winterIcon: Icon = {
  colours: { light: ["#2c62a8", "#1f8f96", "#8a5fb8", "#3f7d4f"], dark: ["#639fee", "#86dbe6", "#c4a0ee", "#93d09a"] },
  foot: 33.2,
  shapes: [
    ...[0, 60, 120, 180, 240, 300].map((turn): Shape => ({ d: "M20 18V4M20 10.5L16 7M20 10.5L24 7", line: "#5b93d8", width: 2.4, turn })),
  ],
};
