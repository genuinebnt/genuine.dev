import { seeded, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { lunarInks } from "./inks";

/** The clouds of needles of the old pine: their middle, half their width and their height. */
const CLOUDS = [[-30, -40, 15, 7], [26, -50, 16, 7], [-15, -61, 14, 7], [15, -73, 14, 7], [-3, -86, 12, 7]] as const;

/** An old pine as gardeners train it, in a raised bed with a stone and moss. Its bed stands on 0; 94 high, 90 wide. */
export function gardenPine(look: Look) {
  const { light, tone } = look;
  const { bark, stone } = lunarInks(look);
  const wood = tone(light ? 0.8 : 0.44, bark);
  const grain = tone(light ? 1 : 0.24, bark);
  const [shade, needle, tip] = light ? [tone(0.62, [58, 112, 96]), tone(0.96, [30, 82, 72]), tone(0.7, [92, 146, 110])] : [tone(0.34, [62, 116, 108]), tone(0.52, [84, 146, 132]), tone(0.72, [128, 186, 158])];

  const bed = (g: Pen) => {
    fill(g, tone(light ? 0.6 : 0.4, [96, 136, 92]), "M-25 -9 Q-18 -14 -8 -12.6 Q4 -15 14 -12 Q22 -12.4 26 -9 Z");
    fill(g, tone(light ? 0.62 : 0.44, stone), "M9 -9 Q9.600 -17 14 -19 Q17 -21 19 -16.600 Q22.600 -15 23 -9 Z");
    line(g, tone(light ? 0.9 : 0.24, stone), 0.5, "M14 -18 Q12.600 -14 13.600 -10 M18.400 -16 Q17 -13 18.600 -10");
    fill(g, tone(light ? 0.4 : 0.42, stone), "M-30 -9.600 h61 v3 h-61 Z");
    fill(g, tone(light ? 0.52 : 0.34, stone), "M-27.600 -6.600 h56.200 V0 h-56.200 Z");
    line(g, tone(light ? 0.8 : 0.18, stone), 0.5, "M-30 -6.600 h61 M-14 -6.600 V0 M1 -6.600 V0 M15 -6.600 V0");
  };
  /** Needles stand up in small fans, the darker ones behind. */
  const needles = (g: Pen, seed: number, half: number, high: number) => {
    const q = seeded(seed);
    fill(g, shade, `M${-half} 1.500 C${-half * 1.1} ${-high * 0.5} ${-half * 0.5} ${-high * 0.9} 0 ${-high * 0.9} C${half * 0.5} ${-high * 0.9} ${half * 1.1} ${-high * 0.5} ${half} 1.500 Q${half * 0.5} 3 0 2.200 Q${-half * 0.5} 3 ${-half} 1.500 Z`);
    for (const [colour, count, reach] of [[needle, 46, 1], [tip, 20, 0.86]] as const) {
      let fans = "";
      for (let i = 0; i < count; i++) {
        const u = q() * 2 - 1;
        const x = u * half * reach;
        const y = 1 - q() * high * 0.72 * Math.sqrt(1 - u * u);
        for (let k = -2; k <= 2; k++) fans += `M${x} ${y} l${k * 0.95 + u * 1.2} ${-3.200 + Math.abs(k) * 0.55} `;
      }
      line(g, colour, 0.4, fans);
    }
  };
  return (g: Pen) => {
    bed(g);
    // The trunk turns twice, and each branch goes to a cloud.
    line(g, wood, 1.900, "M4 -34 C-8 -34 -20 -38 -30 -39 M-1 -46 C10 -44 18 -48 26 -49 M3 -58 C-4 -56 -10 -59 -15 -60 M2 -68 C8 -68 11 -71 15 -72");
    fill(g, wood, "M-9 -11 Q-4.600 -13 -3.600 -19 C-2.400 -27 5.600 -29 3.400 -37 C1.600 -43 -4.600 -45 -3.200 -54 C-2.200 -61 2.200 -63 .6 -70 L-3 -86 L-1.400 -86 L3.400 -71 C5.600 -62 1.400 -59 1 -53 C.8 -46 8.200 -44 8.600 -35 C9 -26 2.600 -24 3.200 -17 Q3.600 -13 8 -11 Z");
    line(g, grain, 0.45, "M-2 -14 Q.6 -19 2 -24 M1 -13 Q1.400 -18 4 -24 M5 -28 Q7.400 -33 5 -39 M3 -30 Q5 -35 2.600 -40 M-1.400 -46 Q-2.400 -51 -1 -56 M.4 -57 Q2.400 -62 2 -67 M-.6 -72 L-1.600 -80");
    CLOUDS.forEach(([x, y, half, high], i) => at(g, x, y, 0, 1, () => needles(g, 40 + i, half, high)));
  };
}
