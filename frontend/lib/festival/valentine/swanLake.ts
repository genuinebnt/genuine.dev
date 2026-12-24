import { ownOf } from "../../themeOptions";
import type { Part } from "../costume";
import { countryBehind } from "../country";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { putSprite, spriteOf } from "../sprite";
import type { birds } from "./birds";
import { valentineInks } from "./inks";
import { lights } from "./lights";

/** The park's trees in groups, how far left of the stall, how high each is, and whether it is a slim one. */
const TREES = [
  { off: 52, high: 34, slim: false },
  { off: 68, high: 25, slim: false },
  { off: 86, high: 38, slim: true },
  { off: 304, high: 30, slim: true },
  { off: 313, high: 37, slim: true },
  { off: 328, high: 26, slim: false },
  { off: 470, high: 22, slim: false },
  { off: 560, high: 30, slim: false },
  { off: 577, high: 39, slim: false },
  { off: 594, high: 27, slim: false },
  { off: 604, high: 36, slim: true },
  { off: 760, high: 26, slim: false },
  { off: 958, high: 32, slim: true },
  { off: 968, high: 26, slim: true },
];
/** What rises over the park: a balloon or two by day, and paper lanterns after dark. */
const BALLOONS = [{ off: 402, up: 72, size: 0.86 }, { off: 700, up: 84, size: 0.5 }];
const LANTERNS = [{ off: 178, up: 62, size: 0.6 }, { off: 214, up: 82, size: 0.5 }, { off: 250, up: 70, size: 0.42 }, { off: 402, up: 88, size: 0.44 }, { off: 446, up: 60, size: 0.36 }, { off: 706, up: 80, size: 0.4 }];

/** The rest of the park: a lake with two swans on it and a small temple beyond, trees in groups, and a footbridge. */
export function swanLake(look: Look, { swan }: Pick<ReturnType<typeof birds>, "swan">) {
  const { light, tone } = look;
  const { lamp } = valentineInks(look);
  const { lantern, balloon } = lights(look);
  const pick = dayOrNight(look);
  const [hills, lawn]: Rgb[] = light ? [[196, 172, 184], [190, 206, 176]] : [[112, 92, 124], [78, 66, 78]];

  const tree = (g: Pen, high: number, slim: boolean, seed: number) => {
    const q = seeded(seed);
    const leaves: Rgb = seed % 3 === 0 ? (light ? [214, 128, 146] : [172, 108, 130]) : light ? [112, 146, 108] : [112, 128, 122];
    const leafy = (amount: number) => tone(amount, leaves);
    line(g, tone(light ? 0.46 : 0.42, [120, 92, 96]), 1.1, `M0 1 V${-high * 0.6}`);
    if (slim) return fill(g, leafy(light ? 0.44 : 0.36), `M0 ${-high} C${high * 0.15} ${-high * 0.7} ${high * 0.13} ${-high * 0.3} 0 ${-high * 0.14} C${-high * 0.13} ${-high * 0.3} ${-high * 0.15} ${-high * 0.7} 0 ${-high} Z`);
    for (let i = 0; i < 7; i++) {
      const turn = q() * TAU;
      g.fillStyle = leafy((light ? 0.36 : 0.3) + q() * 0.14);
      g.beginPath();
      g.arc(Math.cos(turn) * high * 0.17, -high * 0.66 + Math.sin(turn) * high * 0.14, high * (0.17 + q() * 0.06), 0, TAU);
      g.fill();
    }
  };
  /** A round temple with five columns, 30 wide and 30 high. */
  const temple = (g: Pen) => {
    const [marble, edge] = [pick("#fff7f5", "#a897a4"), tone(light ? 0.72 : 0.3, light ? [164, 126, 140] : [60, 48, 66])];
    if (!light) glow(g, 0, -8, 24, lamp, 0.5);
    fill(g, marble, "M-11 -19.4 A11 8.4 0 0 1 11 -19.4 Z M-13 -19.4 H13 V-17 H-13 Z M-15 -2 H15 V.6 H-15 Z");
    line(g, edge, 0.5, "M-11 -19.4 A11 8.4 0 0 1 11 -19.4 M-13 -19.4 H13 V-17 H-13 Z M-15 -2 H15 V.6 H-15 Z M0 -27.6 V-30.6");
    for (let i = 0; i < 5; i++) {
      g.fillStyle = marble;
      g.fillRect(-11.4 + i * 5.2, -17, 2, 15);
      g.strokeRect(-11.4 + i * 5.2, -17, 2, 15);
    }
  };
  const footbridge = (g: Pen) => {
    const wood = tone(light ? 0.56 : 0.44, [166, 126, 118]);
    line(g, wood, 1.7, "M-19 0 Q0 -13 19 0");
    line(g, wood, 0.8, "M-19 -6 Q0 -19 19 -6 M-19 0 V-6 M-10 -4.6 V-10.6 M0 -6.4 V-12.6 M10 -4.6 V-10.6 M19 0 V-6");
  };

  const lies = (g: Pen, room: NonNullable<Part["room"]>, y: number) => {
    const { ridge, stand, along } = countryBehind(look, room, y);
    const back = ridge([[40, 13, 120], [330, 20, 130], [620, 27, 150], [980, 17, 170], [-280, 12, 200]]);
    const near = ridge([[60, 6, 64], [330, 7, 66], [590, 11, 90], [900, 9, 120]]);
    back.lies(g, hills, light ? 0.26 : 0.26);
    stand(g, [{ off: 262 }], () => y - 6.4, () => temple(g));
    // The lake lies between two lawns.
    stand(g, [{ off: 196 }], () => y, () => {
      fill(g, pick("#c6d8ea", "#3b4362"), "M-104 .4 Q-92 -6.6 -60 -7 H64 Q96 -6.4 106 .4 Z");
      line(g, pick("rgba(255,255,255,.95)", "rgba(176,190,226,.5)"), 0.7, "M-62 -5 h26 M-18 -3 h34 M34 -5.2 h22 M-74 -1.8 h22 M52 -2 h26");
      if (!light) line(g, "rgba(255,206,140,.5)", 0.8, "M-72 -4.6 h13 M-70 -3 h9");
    });
    near.lies(g, lawn, light ? 0.62 : 0.62);
    stand(g, TREES, near.top, ({ high, slim }, i) => tree(g, high, slim, i + 3));
    stand(g, [{ off: 676 }], (x) => near.top(x) + 1, () => {
      // The brook it is for, on its way down to the reader.
      const down = y - near.top(along(676)) - 1;
      fill(g, pick("#c6d8ea", "#3b4362"), `M-8 -.6 Q-10 ${down * 0.5} -26 ${down} H15 Q6 ${down * 0.5} 8 -.6 Z`);
      footbridge(g);
    });
  };
  const rising = spriteOf(26, 3, (g) => (light ? balloon : lantern)(g, 0, 0, 1));
  /** The swans swim to and fro together, a swan's length apart, and what is in the air rides on it. Both are back in one `turn`. */
  const moves = (g: Pen, room: NonNullable<Part["room"]>, y: number, turn: number) => {
    const { stand, along } = countryBehind(look, room, y);
    if (ownOf("valentine", look).swans && along(230) > room.x + room.w - room.free + 60)
      for (const [behind, size, off] of [[0, 0.32, 180], [0.35, 0.29, 207]]) {
        const q = turn - behind;
        // Where one turns round it is seen from the front for a moment.
        const heading = Math.max(-1, Math.min(1, Math.cos(q) * 12));
        at(g, along(off) + Math.sin(q) * 15, y - 1.8, 0, 1, () => {
          g.scale(Math.abs(heading), 1);
          swan(g, 0, 0, size, Math.sign(heading) || 1, turn * 2 + behind);
        });
      }
    stand(g, light ? BALLOONS : LANTERNS, () => y, ({ up, size }, i) => putSprite(g, rising, Math.sin(turn + i * 1.3) * 5 * size, -up + Math.sin(turn + 1 + i * 2.1) * 6 * size, size));
  };
  return { lies, moves };
}
