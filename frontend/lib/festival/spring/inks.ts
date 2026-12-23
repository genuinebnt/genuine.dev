import type { Look } from "../look";

export function springInks({ light }: Look) {
  return { vermilion: light ? [204, 74, 52] : [222, 92, 66], bark: light ? [104, 78, 74] : [150, 122, 120], lamp: [255, 176, 110] };
}
