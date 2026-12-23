import type { Look } from "../look";

/** The colours of the paper: confetti, flags, balloons and the fireworks over them. */
export function partyInks({ light }: Look) {
  const gold = light ? [196, 142, 44] : [232, 190, 104];
  const rose = light ? [206, 92, 104] : [222, 124, 128];
  const blue = light ? [84, 130, 186] : [140, 176, 228];
  const cream = light ? [236, 226, 208] : [240, 232, 214];
  const mint = light ? [108, 164, 146] : [140, 200, 180];
  return { gold, rose, blue, cream, mint, paper: [gold, rose, blue, cream, mint], lamp: [252, 204, 126] };
}
