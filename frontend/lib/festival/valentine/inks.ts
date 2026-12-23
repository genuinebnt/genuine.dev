import type { Look } from "../look";

export function valentineInks({ light }: Look) {
  const petals = light
    ? { a: [226, 110, 126], b: [196, 62, 86], d: [132, 30, 54] }
    : { a: [230, 126, 142], b: [196, 78, 102], d: [118, 36, 58] };
  return {
    petals,
    leaf: light ? [92, 124, 92] : [126, 158, 122],
    wax: light ? [172, 46, 66] : [186, 70, 90],
    paper: light ? [255, 250, 246] : [238, 224, 220],
    lamp: [255, 196, 132],
  };
}
