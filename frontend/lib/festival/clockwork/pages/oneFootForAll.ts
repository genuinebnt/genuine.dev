import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Head, Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { woundUp } from "./woundUp";

/** Three times a minute he comes to a good place in the paper: then his foot slows down, stands, and goes on again. */
const ROUND = 20;
const [SLOWS, STANDS, GOES_ON, GOES] = [11, 12, 15.8, 16.8];
/** So many seconds of a round it would go if it always went at its full speed, and how often the wheel turns in them. */
const AT_WORK = SLOWS + 0.5 + 0.5 + (ROUND - GOES);
const TURNS = 10;
/** How far the wheel has turned at a second of its round, in radians. */
const wheelAt = (s: number) => {
  const done = s < SLOWS ? s : s < STANDS ? SLOWS + (s - SLOWS) - (s - SLOWS) ** 2 / 2 : s < GOES_ON ? SLOWS + 0.5 : s < GOES ? SLOWS + 0.5 + (s - GOES_ON) ** 2 / 2 : SLOWS + 1 + (s - GOES);
  return (done / AT_WORK) * TURNS * TAU;
};
type Pulley = { x: number; y: number; r: number };
const WHEEL: Pulley = { x: 110, y: -25, r: 17 };
const [CRANK, MILL, FAN]: readonly Pulley[] = [{ x: 74, y: -12, r: 5 }, { x: 92, y: -69, r: 4.4 }, { x: 128, y: -74, r: 3.4 }];
const SHELF = -60;
const CRADLE = { x: 36, y: -4 };
const PEDAL = { x: 143, y: -5 };
const HIM = { x: 184, chin: -62 };
const WINDOW = { left: -100, right: -28, top: -92, sill: -36 };

/** Graph: one treadle, and from its wheel a belt goes to the cradle, one to the coffee mill, one to a small fan. Father sits there behind his newspaper, and his foot goes. */
export const oneFootForAll: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, light, tone, pick, wash, rim, cloths, plate, disc, floor, shade, shine, falls, glass, faintly, pale, near, dusk, behind, wood, woodDark, brass, brassDark, steelDark, white, skins, head, shoe, dark, mouthInk } = kit;
  const father: Head = { skin: skins.brown, hair: "short", ink: pick("#3e2e2b", "#2e2425"), glasses: brass };
  const [paper, print] = [pick("#f8f3e6", "#d6cfc0"), pick("#a9a6a6", "#87848a")];
  const chair = cloths.green;
  const pane = `M${WINDOW.left} ${WINDOW.sill}V${WINDOW.top}H${WINDOW.right}V${WINDOW.sill}Z`;

  /** The head of a baby in its bonnet, its chin at 0, 0: hardly any forehead under one curl, and all cheeks. As long as it sleeps it has its dummy. `calls` is how far its mouth is open. */
  const baby = (g: Pen, wakes: number, open: number, calls: number) => {
    const { skin, shade: dim, blush } = skins.brown;
    const x = 1.6 * wakes;
    fill(g, white, "M-12 -7C-13.6 -23 13.6 -23 12 -7C11 -1 6 1.6 0 1.6C-6 1.6 -11 -1 -12 -7Z");
    line(g, cloths.linen.shade, 0.9, "M-10.8 -11q-1.8 -2.4 .8 -3.8q-.6 -3 2.4 -3.4q.6 -2.8 3.6 -2.2q1.8 -2 4 0q3 -.6 3.6 2.2q3 .4 2.4 3.4q2.6 1.4 .8 3.8");
    fill(g, skin, "M-9.4 -7.6C-9.8 -17 9.8 -17 9.4 -7.6C10.4 -2 5 .4 0 .4C-5 .4 -10.4 -2 -9.4 -7.6Z");
    line(g, pick("#4a3631", "#372a29"), 1.3, "M.6 -14.4C-3.4 -14 -3 -10.6 -.4 -11.2C1.4 -11.6 .6 -13 -.4 -12.6");
    for (const side of [-1, 1]) oval(g, blush, side * 6 + x * 0.4, -3.8, 2.6, 2.1);
    eyes(g, [[-4 + x, -6.4], [4 + x, -6.4]], 1.9, open, dark);
    line(g, dim, 1, `M${x - 0.7} -4.6q.7 .7 1.4 0`);
    if (wakes < 0.4) {
      oval(g, cloths.blue.cloth, 0, -2.2, 2.9, 2);
      disc(g, cloths.ochre.cloth, 0, -1.8, 1.4, 0.5);
    } else if (calls > 0.1) oval(g, mouthInk, x, -2, 1.5 + 0.5 * calls, 0.6 + 1.7 * calls);
    else line(g, mouthInk, 1, `M${x - 1.8} -2.6q1.8 1.6 3.6 0`);
    // The bow under its chin.
    fill(g, cloths.blue.cloth, "M0 1.4L-4.4 -.6V4ZM0 1.4L4.4 -.6V4Z");
  };

  /** A belt round two pulleys, with the seams in it that show how it runs. */
  const belt = (g: Pen, a: Pulley, b: Pulley, runs: number) => {
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    const way = Math.atan2(b.y - a.y, b.x - a.x);
    const open = Math.acos((a.r - b.r) / far);
    const sides = [1, -1].map((side): readonly [Place, Place] => {
      const turn = way + side * open;
      return [[a.x + a.r * Math.cos(turn), a.y + a.r * Math.sin(turn)], [b.x + b.r * Math.cos(turn), b.y + b.r * Math.sin(turn)]];
    });
    line(g, pick("#8a6348", "#7a5a45"), 1.7, sides.map(([from, to]) => `M${from}L${to}`).join(""));
    g.save();
    g.setLineDash([1.6, 9]);
    for (const [i, [from, to]] of sides.entries()) {
      g.lineDashOffset = (i ? 1 : -1) * ((runs * a.r) % 10.6);
      g.lineCap = "butt";
      g.strokeStyle = pick("#e8d2b4", "#cdb797");
      g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(...from);
      g.lineTo(...to);
      g.stroke();
    }
    g.restore();
  };
  const pulley = (g: Pen, { x, y, r }: Pulley, turn: number) => {
    disc(g, brassDark, x, y, r + 0.7, 0.7);
    disc(g, brass, x, y, r - 1, 0.5);
    line(g, brassDark, 0.9, `M${x - (r - 1.4) * Math.cos(turn)} ${y - (r - 1.4) * Math.sin(turn)}L${x + (r - 1.4) * Math.cos(turn)} ${y + (r - 1.4) * Math.sin(turn)}`);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, light ? "#f3f6fb" : "#131826", pane);
          g.save();
          g.clip(new Path2D(pane));
          fill(g, pale, "M-104 -30V-78H-78V-30ZM-78 -30V-66H-52V-30ZM-52 -30V-84H-20V-30Z");
          for (const [x, y] of [[-95, -70], [-95, -54], [-68, -58], [-44, -76], [-34, -76], [-34, -60]]) fill(g, near, `M${x} ${y}h6v8h-6Z`);
          // Stairs down into the yard, and a line between two poles with the washing on it.
          line(g, near, 1.4, "M-52 -56H-44L-26 -34M-52 -61H-43L-24 -39M-39 -56V-50M-33 -49V-43");
          line(g, near, 2.4, "M-77 -36V-45M-77 -44H-72V-42");
          line(g, near, 1, "M-92 -36V-52M-94 -51H-90M-62 -36V-52M-64 -51H-60M-92 -51Q-77 -48 -62 -51");
          fill(g, near, "M-88 -50h6v7h-6ZM-79 -49h8l-1 6h-2.4l-.6 -3l-.6 3h-2.4Z");
          g.restore();
          dusk(g, pane, [WINDOW.top, WINDOW.sill]);
        });
        floor(g);
        shade(g, 114, -0.6, 96, 0.8);
        // The lamp over the cradle hangs from the ceiling.
        line(g, dark, 1, `M${CRADLE.x + 6} -140V-90`);
        shine(g, CRADLE.x + 6, -80, 66);
        falls(g, CRADLE.x + 6, [-81.4, 11.6], -2.4);
        fill(g, glass(pick("#f2ecdd", "#ccc"), "#ffeab8"), `M${CRADLE.x + 1} -81h10q-5 5 -10 0Z`);
        plate(g, cloths.ochre.cloth, `M${CRADLE.x - 6} -80.6Q${CRADLE.x - 4} -90 ${CRADLE.x + 3} -91H${CRADLE.x + 9}Q${CRADLE.x + 16} -90 ${CRADLE.x + 18} -80.6Q${CRADLE.x + 6} -83 ${CRADLE.x - 6} -80.6Z`, 0.8);
        // The shelf with the mill on it. What it grinds falls into its drawer.
        plate(g, wood, `M78 ${SHELF + 3}V${SHELF}H146V${SHELF + 3}Z`, 0.8);
        line(g, woodDark, 1.7, `M84 ${SHELF + 3}V${SHELF + 9}L91 ${SHELF + 3}M140 ${SHELF + 3}V${SHELF + 9}L133 ${SHELF + 3}`);
        plate(g, pick("#b5764f", "#966248"), `M${MILL.x - 9} ${SHELF}V${SHELF - 14}H${MILL.x + 9}V${SHELF}Z`, 0.8);
        plate(g, pick("#c98a62", "#a97255"), `M${MILL.x - 6} ${SHELF - 1.4}V${SHELF - 6}H${MILL.x + 6}V${SHELF - 1.4}Z`, 0.6);
        oval(g, brass, MILL.x, SHELF - 3.6, 1);
        plate(g, brass, `M${MILL.x - 7} ${SHELF - 14}Q${MILL.x - 6} ${SHELF - 20} ${MILL.x} ${SHELF - 20}Q${MILL.x + 6} ${SHELF - 20} ${MILL.x + 7} ${SHELF - 14}Z`, 0.7);
        plate(g, steelDark, `M${FAN.x - 6} ${SHELF}Q${FAN.x - 5} ${SHELF - 3} ${FAN.x - 1.4} ${SHELF - 3.4}V${FAN.y}H${FAN.x + 1.4}V${SHELF - 3.4}Q${FAN.x + 5} ${SHELF - 3} ${FAN.x + 6} ${SHELF}Z`, 0.7);
        // The stand of the wheel, and the chair he sits in.
        line(g, woodDark, 3.4, `M${WHEEL.x - 14} 0L${WHEEL.x} ${WHEEL.y}L${WHEEL.x + 14} 0M${WHEEL.x - 9} -8H${WHEEL.x + 9}`);
        plate(g, chair.shade, `M${HIM.x - 25} -6V-60C${HIM.x - 27} -90 ${HIM.x + 27} -90 ${HIM.x + 25} -60V-6Z`, 0.9);
        plate(g, chair.cloth, `M${HIM.x - 19} -20V-58C${HIM.x - 20} -82 ${HIM.x + 20} -82 ${HIM.x + 19} -58V-20Z`, 0.7);
        for (const dx of [-24, 24]) plate(g, wood, `M${HIM.x + dx - 2.6} -7H${HIM.x + dx + 2.6}L${HIM.x + dx + 1.6} 0H${HIM.x + dx - 1.6}Z`, 0.7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        const turn = wheelAt(s);
        const isStill = smooth((s - STANDS + 0.4) / 0.6) * (1 - smooth((s - GOES_ON - 0.4) / 0.8));
        behind(g, () => {
          // The pump in the yard has always dripped.
          const u = (t % 2.5) / 2.5;
          faintly(g, smooth(u * 5) * (1 - smooth((u - 0.72) / 0.1)), () => oval(g, near, -72, -41.4 + 5.4 * smooth((u - 0.3) / 0.42) ** 2, 1, 1.4));
          line(g, wood, 2.6, `${pane}M${(WINDOW.left + WINDOW.right) / 2} ${WINDOW.top}V${WINDOW.sill}M${WINDOW.left} -72H${WINDOW.right}`);
          fill(g, wood, `M${WINDOW.left - 5} ${WINDOW.sill}H${WINDOW.right + 5}V${WINDOW.sill + 3.4}H${WINDOW.left - 5}Z`);
        });

        // ── The wheel, and what it drives ──
        belt(g, WHEEL, CRANK, turn);
        belt(g, WHEEL, MILL, turn);
        belt(g, WHEEL, FAN, turn);
        at(g, WHEEL.x, WHEEL.y, turn, 1, () => {
          g.strokeStyle = rim;
          g.lineWidth = 5;
          g.beginPath();
          g.arc(0, 0, WHEEL.r - 1, 0, TAU);
          g.stroke();
          g.strokeStyle = cloths.iron.cloth;
          g.lineWidth = 3.6;
          g.stroke();
          for (let i = 0; i < 5; i++) line(g, cloths.iron.cloth, 2.2, `M0 0Q${8 * Math.cos((i / 5) * TAU + 0.3)} ${8 * Math.sin((i / 5) * TAU + 0.3)} ${15 * Math.cos((i / 5) * TAU)} ${15 * Math.sin((i / 5) * TAU)}`);
          disc(g, brass, 0, 0, 3, 0.7);
          disc(g, brass, 9, 0, 1.7, 0.6);
        });
        pulley(g, CRANK, turn / 2);
        pulley(g, MILL, turn);
        const handle: Place = [MILL.x + 9 * Math.cos(turn), SHELF - 21 + 2.4 * Math.sin(turn)];
        line(g, steelDark, 1.7, `M${MILL.x} ${SHELF - 20}V${SHELF - 22}L${handle}`);
        disc(g, cloths.ruby.cloth, handle[0], handle[1] - 1.6, 2, 0.6);
        at(g, FAN.x, FAN.y, 0, 1, () => {
          for (let i = 0; i < 4; i++) at(g, 0, 0, turn * 3 + (i / 4) * TAU, 1, () => plate(g, brass, "M0 -1C3 -6 7 -8 9.6 -5C9.6 -1 5 1.4 0 1Z", 0.5));
          disc(g, brassDark, 0, 0, 2.2, 0.6);
        });
        // The wind of it goes over to him.
        for (const i of [0, 1]) {
          const u = (t / 2.5 + i * 0.5) % 1;
          faintly(g, (1 - isStill) * 0.6 * Math.sin(Math.PI * u), () => line(g, tone(light ? 0.34 : 0.5, ink.SLATE), 1.2, `M${142 + 15 * u} ${-79 + i * 6}q4 -2.4 8 0t8 0`));
        }

        // ── The cradle ──
        const rocks = 0.12 * Math.sin(turn / 2);
        const pin: Place = [CRANK.x - 3.4 * Math.cos(turn / 2), CRANK.y - 3.4 * Math.sin(turn / 2)];
        const wakes = momentOf(s, [STANDS + 0.4], GOES_ON - STANDS + 1, 0.6);
        at(g, CRADLE.x, CRADLE.y, rocks, 1, () => {
          fill(g, pick("#e9dcc4", "#8d8272"), "M-30 -38Q-31 -58 -11 -58Q-5 -58 -5 -52L-8 -24H-30Z");
          plate(g, white, "M-26 -24Q-28 -40 -14 -41Q0 -41 2 -24Z", 0.6);
          at(g, -10, -29 - 3.4 * wakes, 0.14 - 0.1 * wakes, 1.18, () => {
            baby(g, wakes, wakes > 0.4 ? blinks(t, 14.6) : 0, 0.75 * wakes * (0.7 + 0.3 * Math.sin(s * 5)));
          });
          fill(g, cloths.blue.cloth, "M-2 -24Q0 -35 12 -35Q26 -34 28 -24Z");
          for (const [x, y] of [[8, -30], [16, -31], [22, -27]]) oval(g, cloths.linen.cloth, x, y, 1.3);
          // A small hand comes over the edge.
          const up: Place = [10 + 2 * Math.sin(s * 7) * wakes, -22 - 21 * wakes];
          if (wakes > 0.02) {
            line(g, white, 5, `M4 -22L${up[0] - 0.6} ${up[1] + 5}`);
            oval(g, skins.brown.skin, up[0], up[1], 3, 3);
            for (const [dx, dy] of [[-3.4, -2.4], [-1.2, -4.2], [1.4, -4.2], [3.4, -2.4]]) line(g, skins.brown.skin, 1.7, `M${up}l${dx} ${dy}`);
          }
          plate(g, wood, "M-32 -26H31L26 -7Q0 -3 -27 -7Z", 0.9);
          line(g, woodDark, 1, "M-29 -22H28M-12 -21L-10.6 -6M10 -21L9 -6");
          oval(g, cloths.ruby.cloth, -1, -14, 1.8);
          plate(g, wood, "M-30 -7Q0 9 29 -7L31 -4.4Q0 12 -32 -4.4Z", 0.8);
        });
        const hooked: Place = [CRADLE.x + 26 * Math.cos(rocks) + 12 * Math.sin(rocks), CRADLE.y - 12 + 26 * Math.sin(rocks)];
        line(g, steelDark, 1.8, `M${pin}L${hooked}`);
        for (const [x, y] of [pin, hooked]) disc(g, brass, x, y, 1.5, 0.5);

        // ── Father ──
        const treads = 0.17 * Math.sin(turn);
        const crank: Place = [WHEEL.x + 9 * Math.cos(turn), WHEEL.y + 9 * Math.sin(turn)];
        line(g, steelDark, 1.8, `M${crank}L${PEDAL.x - 12 * Math.cos(treads)} ${PEDAL.y - 12 * Math.sin(treads)}`);
        line(g, woodDark, 2, `M${PEDAL.x} 0V${PEDAL.y}`);
        at(g, PEDAL.x, PEDAL.y, treads, 1, () => plate(g, wood, "M-14 -1.4H11.6V1.4H-14Z", 0.8));
        // The leg that rests is slung over nothing at all, and the other one works.
        const trousers = cloths.slate;
        line(g, trousers.shade, 8, `M${HIM.x + 6} -19L${HIM.x + 13} -21L${HIM.x + 14} -5`);
        shoe(g, dark, HIM.x + 13, 0, -1);
        const heel: Place = [PEDAL.x + 8 * Math.cos(treads), PEDAL.y - 1.6 + 8 * Math.sin(treads)];
        line(g, trousers.cloth, 8, `M${HIM.x - 4} -20L${HIM.x - 25} ${-24.6 + 6 * treads}L${heel[0] + 1} ${heel[1] - 6}`);
        at(g, ...heel, treads, 1.1, () => shoe(g, dark, 0, 0, -1));
        fill(g, cloths.plum.cloth, `M${HIM.x - 15} -20C${HIM.x - 17} -44 ${HIM.x - 13} -58 ${HIM.x - 6} -61H${HIM.x + 6}C${HIM.x + 13} -58 ${HIM.x + 17} -44 ${HIM.x + 15} -20Z`);
        const reads = (1 - isStill) * 0.8 * Math.sin((t / 60) * TAU * 18);
        const tuft = (1 - isStill) * (2 + 1.4 * often(84));
        at(g, HIM.x - 1, HIM.chin - 2.6 * isStill + 0.3 * often(13), 0, 1.32, () => {
          head(g, father, { gaze: [reads, 0.75 - 0.2 * isStill], open: blinks(t, 6.4), brows: 2 * isStill });
          fill(g, father.ink, `M-3 -17.4Q${-1 + tuft} -23 ${3 + tuft * 1.6} -22Q2 -20 3 -17Z`);
        });
        // The paper: so much of it that nothing else is seen of him.
        const shakes = isStill * 0.4 * Math.sin(s * 9);
        const [top, low] = [-66 + shakes - 1.4 * isStill, -28 + shakes];
        for (const side of [-1, 1]) line(g, cloths.plum.shade, 7.4, `M${HIM.x + side * 14} -52L${HIM.x - 1 + side * 37} -37L${HIM.x - 1 + side * 34} -43`);
        plate(g, paper, `M${HIM.x - 33} ${top + 2}L${HIM.x - 1} ${top - 0.6}L${HIM.x + 31} ${top + 2}V${low - 1.6}L${HIM.x - 1} ${low + 2}L${HIM.x - 33} ${low - 1.6}Z`, 0.9);
        line(g, print, 0.8, `M${HIM.x - 1} ${top}V${low + 1.6}`);
        const lines = (x: number, y: number, count: number, wide: number) => Array.from({ length: count }, (_, i) => `M${x} ${y + i * 3.4}h${wide - (i === count - 1 ? 5 : 0)}`).join("");
        line(g, print, 2.2, `M${HIM.x - 29} ${top + 7}h23M${HIM.x + 5} ${top + 7}h14`);
        line(g, print, 1, lines(HIM.x - 29, top + 13, 7, 10) + lines(HIM.x + 5, top + 13, 3, 22) + lines(HIM.x + 5, top + 26, 3, 9));
        fill(g, wash(ink.SLATE, 0.5, 0.42), `M${HIM.x - 16} ${top + 12}h11v18h-11ZM${HIM.x + 17} ${top + 24.4}h10v9h-10Z`);
        for (const side of [-1, 1]) {
          const x = HIM.x - 1 + side * 31.6;
          oval(g, skins.brown.skin, x + side * 0.6, -45, 3.4, 4);
          for (const dy of [-2.6, 0, 2.6]) line(g, skins.brown.skin, 2.2, `M${x} ${-45 + dy}l${-side * 4} -.4`);
        }
      },
    },
  };
};
