import type { Alive } from "../alive";
import type { Look } from "../look";
import { clockworkIcon } from "./icon";

export const clockworkAlive = (_: Look): Alive => ({
  icon: clockworkIcon,
  sign: { stand: ({ w, h }) => ({ x: w * 0.3, y: h - 40, size: 1 }), board: () => undefined, face: { up: 30, ink: "#000" } },
  tale: { chapters: 12, draw: () => undefined },
  secret: { spot: { x: 1100, y: 100, w: 30, h: 30 }, draw: () => undefined },
});
