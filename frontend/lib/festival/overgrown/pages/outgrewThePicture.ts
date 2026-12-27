import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { waypoints } from "../../waypoints";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute somebody new sits on the stool. The minute begins with a strip that is just finished. */
const [ROUND, BEGINS] = [20, 14.4];
/** The booth, the opening of its cabin, the stool in it, and the slot at its side. */
const BOOTH = { x: 117, to: 205, top: -81 };
const CABIN = { x: 124, to: 170, top: -76 };
const STOOL: Place = [144, -20];
const SLOT = { x: BOOTH.x, y: -51 };
/** In a round: when it flashes, once for every picture. */
const FLASHES = [2.2, 5.6, 9, 12.4] as const;
/** One picture of the strip, and the white round it. */
const PICTURE = { wide: 19.5, high: 22, gap: 2.2 };
const STRIP = { long: 4 * (PICTURE.wide + PICTURE.gap) + PICTURE.gap, high: PICTURE.high + 2 * PICTURE.gap };
/** When the strip comes loose and when it lies in the grass; when the curtain is drawn, and when it opens for the next one. */
const [FALLS, LIES, DRAWN, OPENS] = [17, 18.8, 18.2, 19.5] as const;
/** How the strip gets out: one picture further after every flash. */
const COMES = waypoints(FLASHES.flatMap((when, i) => [[when + 0.35, i, 0], [when + 1.25, i + 1, 0]] as const));
/** How far the flower has grown, from a shoot, 0, to one that is too tall, 3. */
const GROWS = waypoints([[3, 0, 0], [5, 1, 0], [6.4, 1, 0], [8.4, 2, 0], [9.8, 2, 0], [11.8, 3, 0]]);

/** One series: on the stool of the photo booth a sunflower has come up. A shoot, a bud, a flower, and then it was too tall for the picture. */
export const outgrewThePicture: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, black, plate, rod, leaf, greens, shade, meadow, grass, ivy, fern, glass, farTree, often, near, pale, behind } = grownOver(look);
  const [front, frontDark, frontLight] = [wash([112, 164, 162], 0.95, 0.66), wash([76, 126, 128], 0.95, 0.58), wash([240, 230, 206], 0.97, 0.78)];
  const [inside, insideDark] = [wash([206, 222, 216], 0.95, 0.34), wash([170, 194, 190], 0.95, 0.26)];
  const [cloth, clothDark] = [wash([222, 106, 82], 0.96, 0.8), wash([184, 78, 62], 0.96, 0.7)];
  const [petal, petalDark, seeds, stalk, stalkDark] = [wash([252, 200, 64], 0.98, 0.94), wash([228, 158, 42], 0.97, 0.86), wash([120, 78, 54], 0.96, 0.8), wash([122, 172, 88], 0.95, 0.84), wash([84, 134, 74], 0.95, 0.74)];
  const [steel, paper] = [wash(ink.steel, 0.92, 0.72), wash([255, 253, 246], 1, 0.94)];

  /** Its bloom, seen from in front. */
  const bloom = (g: Pen, r: number, edge = 0.6) => {
    for (const [colour, late, long] of [[petalDark, 0.5, 1.02], [petal, 0, 1]] as const) for (let i = 0; i < 12; i++) at(g, 0, 0, ((i + late) * TAU) / 12, r * long, () => plate(g, colour, "M-.2 -.3C-.34 -.6 -.16 -.94 0 -1C.16 -.94 .34 -.6 .2 -.3Z", edge / r));
    oval(g, rim, 0, 0, r * 0.47);
    oval(g, seeds, 0, 0, r * 0.42);
    for (let i = 0; i < 7; i++) oval(g, petalDark, r * 0.26 * Math.cos((i * TAU) / 7), r * 0.26 * Math.sin((i * TAU) / 7), r * 0.045);
  };
  /**
   * The sunflower from the seat up, `grown` from 0, a shoot, to 3, too tall. `tilt` leans its head. Its head is where it would be if nothing were over it, so that a
   * picture can cut it off; `roof` is how high it may get in the cabin, and there it has to stoop.
   */
  const sunflower = (g: Pen, grown: number, tilt: number, roof?: number) => {
    const high = [7, 24, 37, 62].reduce((sum, h, i, all) => (grown > i - 1 ? mix([i ? all[i - 1] : 0, 0], [h, 0], Math.min(1, grown - i + 1))[0] : sum), 0);
    const stoops = roof === undefined ? 0 : Math.max(0, high - roof);
    const [hx, hy]: Place = [tilt * 5 - stoops * 0.3, -(high - stoops)];
    const thick = 1.5 + 0.7 * Math.min(1, grown);
    rod(g, stalk, thick, `M0 0C${0.7 * stoops} ${hy * 0.4} ${hx * 0.2 + stoops * 0.7} ${hy * 0.96} ${hx} ${hy}`, 1.1);
    const leaves = [[0.2, 1, 7], [0.36, -1, 8], [0.6, 1, 8.6]] as const;
    for (const [up, side, long] of leaves) {
      const size = long * Math.min(1, Math.max(0, grown * 1.1 - up * 1.2));
      if (size > 1) leaf(g, hx * up * up * 0.4 + 1.5 * stoops * up * (1 - up), hy * up, size, size * 0.62, side > 0 ? -0.5 - 0.12 * tilt : -2.64 - 0.12 * tilt, side > 0 ? stalk : stalkDark, 0.5);
    }
    // The first two leaves; then a bud, and out of it the bloom.
    const shoot = 1 - Math.min(1, grown * 1.6);
    if (shoot > 0) for (const turn of [-2.5, -0.64]) leaf(g, hx, hy + 0.6, 7 * shoot, 3 * shoot, turn, stalk, 0.5);
    const bud = Math.min(1, Math.max(0, grown * 1.4 - 0.3));
    const opens = smooth(grown - 1);
    at(g, hx, hy, 0.24 * tilt - 0.012 * stoops, 1, () => {
      if (opens > 0.02) bloom(g, 5 + 6.4 * opens + 0.6 * Math.max(0, grown - 2));
      if (bud <= 0 || opens > 0.5) return;
      const r = 4.4 * bud * (1 - opens);
      plate(g, stalk, `M${-r} ${-r * 0.2}C${-r} ${r * 1.1} ${r} ${r * 1.1} ${r} ${-r * 0.2}L${r * 0.6} ${-r * 1.5}L${r * 0.3} ${-r * 0.7}L0 ${-r * 1.8}L${-r * 0.3} ${-r * 0.7}L${-r * 0.6} ${-r * 1.5}Z`, 0.6);
    });
  };

  /** The strip, its left end at 0 and its middle at 0: a shoot, a bud, a flower, and the last of it. */
  const strip = (g: Pen) => {
    const { wide, high, gap } = PICTURE;
    plate(g, paper, `M0 ${-STRIP.high / 2}H${STRIP.long}V${STRIP.high / 2}H0Z`, 0.8);
    for (let i = 0; i < 4; i++) at(g, gap + i * (wide + gap), -high / 2, 0, 1, () => {
      const frame = `M0 0H${wide}V${high}H0Z`;
      g.save();
      g.clip(new Path2D(frame));
      fill(g, wash([198, 224, 222], 0.98, 0.72), frame);
      fill(g, wash([240, 186, 166], 0.95, 0.66), `M0 0H4.4Q3.2 ${high / 2} 4.4 ${high}H0Z`);
      // In the last one it has grown out of it: a stem from end to end, and over the edge a few petals.
      const [size, tilt] = [[1.05, 0], [0.7, 0.4], [0.56, -0.7], [0.8, 0]][i];
      at(g, wide / 2 + 0.8, high - 1.4, 0, size, () => sunflower(g, i, tilt, i === 2 ? 25 : undefined));
      if (i === 3) at(g, wide / 2 + 0.8, -3.6, 0, 1, () => bloom(g, 11));
      plate(g, clothDark, `M${wide / 2 - 5.4} ${high - 1.8}h12.4v3h-12.4Z`, 0.5);
      g.restore();
      line(g, tone(light ? 0.3 : 0.4, [70, 90, 92]), 0.5, frame);
    });
  };

  const booth = (g: Pen) => {
    const { x, to, top } = BOOTH;
    shade(g, (x + to) / 2, 54);
    // The sign on its roof, and the booth, with a round corner on each side.
    plate(g, front, `M${x} ${FLOOR + 1}V${top + 6}Q${x} ${top} ${x + 6} ${top}H${to - 6}Q${to} ${top} ${to} ${top + 6}V${FLOOR + 1}Z`, 1);
    fill(g, frontDark, `M${x + 0.6} ${FLOOR + 0.8}V${FLOOR - 7}H${to - 0.6}V${FLOOR + 0.8}Z`);
    fill(g, frontLight, `M${x + 0.6} ${FLOOR - 11.4}H${to - 0.6}V${FLOOR - 8.6}H${x + 0.6}Z`);
    // A mirror for one's hair, and where the coins go in.
    const glassy = wash([206, 228, 232], 0.95, 0.5);
    plate(g, steel, "M177 -70Q177 -73 180 -73H195Q198 -73 198 -70V-46Q198 -43 195 -43H180Q177 -43 177 -46Z", 0.9);
    fill(g, glassy, "M179.4 -69.6Q179.4 -70.8 180.6 -70.8H194.4Q195.6 -70.8 195.6 -69.6V-46.4Q195.6 -45.2 194.4 -45.2H180.6Q179.4 -45.2 179.4 -46.4Z");
    line(g, `rgba(255,255,255,${light ? 0.9 : 0.24})`, 1.6, "M182.4 -56L190 -67M184 -50L193 -63");
    plate(g, steel, "M182 -37H193V-27H182Z", 0.7);
    line(g, black, 1.2, "M187.5 -34.6V-29.6");
  };
  const cabin = `M${CABIN.x} ${FLOOR - 0.6}V${CABIN.top + 3}Q${CABIN.x} ${CABIN.top} ${CABIN.x + 3} ${CABIN.top}H${CABIN.to - 3}Q${CABIN.to} ${CABIN.top} ${CABIN.to} ${CABIN.top + 3}V${FLOOR - 0.6}Z`;
  const stool = (g: Pen) => {
    const [x, y] = STOOL;
    rod(g, steel, 2.2, `M${x} ${y + 3}V${FLOOR - 2}`);
    plate(g, steel, `M${x - 7} ${FLOOR - 0.8}Q${x - 6} ${FLOOR - 3.4} ${x} ${FLOOR - 3.4}T${x + 7} ${FLOOR - 0.8}Z`, 0.7);
    plate(g, clothDark, `M${x - 10} ${y + 0.6}Q${x - 10} ${y - 1.4} ${x - 8} ${y - 1.4}H${x + 8}Q${x + 10} ${y - 1.4} ${x + 10} ${y + 0.6}V${y + 2}Q${x + 10} ${y + 4} ${x + 8} ${y + 4}H${x - 8}Q${x - 10} ${y + 4} ${x - 10} ${y + 2}Z`, 0.8);
  };
  /** The curtain, from its rail to the height of a knee. It hangs at the right, and `drawn` closes it. */
  const curtain = (g: Pen, drawn: number, sways: number) => {
    const from = CABIN.to - 0.6 - 13 - (CABIN.to - CABIN.x - 14) * drawn;
    const [top, low] = [CABIN.top + 3.6, -27];
    const wide = CABIN.to - 0.6 - from;
    const folds = 5;
    let hem = "";
    for (let i = folds; i > 0; i--) hem += `Q${from + (wide * (i - 0.5)) / folds + sways} ${low + 2.4} ${from + (wide * (i - 1)) / folds + sways * (1 - (i - 1) / folds)} ${low}`;
    plate(g, cloth, `M${from} ${top}H${CABIN.to - 0.6}V${low}${hem}Z`, 0.8);
    for (let i = 1; i < folds; i++) line(g, clothDark, 1 + 0.9 * drawn, `M${from + (wide * i) / folds} ${top + 1}Q${from + (wide * i) / folds + 0.4 * sways} ${(top + low) / 2} ${from + (wide * i) / folds + sways * (1 - i / folds)} ${low - 0.4}`);
    rod(g, steel, 1.5, `M${CABIN.x + 1} ${CABIN.top + 3}H${CABIN.to - 1}`, 1);
  };
  /** PHOTO, in a box with a light in it. */
  const sign = (g: Pen) => {
    plate(g, frontDark, "M129 -81V-93.6Q129 -95.6 131 -95.6H191Q193 -95.6 193 -93.6V-81Z", 0.9);
    plate(g, glass(wash([255, 246, 222], 0.98), "#ffe3a6"), "M131.6 -83.2V-93H190.4V-83.2Z", 0.5);
    g.fillStyle = pick(black);
    g.font = "800 9.4px ui-sans-serif, system-ui, sans-serif";
    [g.textAlign, g.textBaseline] = ["center", "middle"];
    for (const [i, letter] of [..."PHOTO"].entries()) g.fillText(letter, 140 + i * 10.5, -87.7);
  };
  const pick = (dark: string) => (light ? dark : "#4a3426");
  /** What lies on the ground of the wheel far away. */
  const wheel = { x: -118, y: -52, r: 42 };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, high] of [[-300, 48], [-262, 62], [-222, 44], [10, 58], [58, 44], [224, 56]] as const) farTree(g, x, -4, high, pale, 5);
          line(g, pale, 3, `M${wheel.x} ${wheel.y}L${wheel.x - 26} -4M${wheel.x} ${wheel.y}L${wheel.x + 26} -4`);
        });
        meadow(g, 37, 22);
        booth(g);
        ivy(g, 171, FLOOR, 33, 30, 7, 5.6, 12, { k: 0.92, edge: 0.3, rise: (u) => 0.2 + 0.7 * u, tints: greens(0.95) });
        fill(g, inside, cabin);
        g.save();
        g.clip(new Path2D(cabin));
        fill(g, insideDark, `M${CABIN.x} ${FLOOR}V-14H${CABIN.to}V${FLOOR}Z`);
        fill(g, insideDark, `M${CABIN.x} -90H${CABIN.x + 5}V${FLOOR}H${CABIN.x}Z`);
        g.restore();
        line(g, rim, 1, cabin);
        grass(g, [[211, 12], [221, 8], [-60, 9], [-20, 11]], 29);
        fern(g, 209, FLOOR + 1, 13, 0.9);
        sign(g);
      },
      moves: (g, t) => {
        behind(g, () => {
          // The big wheel: the wind turns it, and a small tree grows in every one of its cabins.
          const { x, y, r } = wheel;
          g.strokeStyle = pale;
          for (const [k, wide] of [[1, 2.4], [0.84, 1.4]] as const) {
            g.lineWidth = wide;
            g.beginPath();
            g.arc(x, y, r * k, 0, TAU);
            g.stroke();
          }
          for (let i = 0; i < 8; i++) {
            const turn = ((i + t / 30) * TAU) / 8;
            const [cx, cy] = [x + r * Math.cos(turn), y + r * Math.sin(turn)];
            line(g, pale, 1.1, `M${x} ${y}L${cx} ${cy}`);
            fill(g, near, `M${cx - 5} ${cy + 3}H${cx + 5}L${cx + 3.6} ${cy + 8}H${cx - 3.6}Z`);
            oval(g, near, cx, cy - 1, 4.4, 4);
          }
        });
        const u = (t + BEGINS) % ROUND;
        const grown = GROWS(u)[0];
        const flash = Math.max(...FLASHES.map((when) => smooth((u - when) / 0.12) * (1 - smooth((u - when - 0.16) / 0.7))));
        // For every picture it holds its head another way.
        const poses = waypoints([[1, 0, 0], [1.8, 0.5, 0], [4.4, 0.5, 0], [5.2, -0.9, 0], [7.6, -0.9, 0], [8.4, 0.9, 0], [10.6, 0.9, 0], [11.4, 0, 0]])(u)[0];
        const swings = poses + 0.16 * often(t, 15) * Math.min(1, grown);
        const drawn = smooth((u - DRAWN + 0.7) / 0.7) * (1 - smooth((u - OPENS + 0.3) / 0.8)) + 0;
        // While the curtain is closed the next one takes its place.
        const isNext = u > DRAWN + 0.2;
        g.save();
        g.clip(new Path2D(cabin));
        if (flash > 0.01) {
          g.globalAlpha = flash * (light ? 0.8 : 0.62);
          fill(g, "#fffbe8", cabin);
          g.globalAlpha = 1;
        }
        stool(g);
        at(g, STOOL[0], STOOL[1] - 1, 0, 1, () => sunflower(g, isNext ? 0 : grown, isNext ? 0 : swings, 42));
        curtain(g, drawn, 0.9 * often(t, 13) + 1.6 * often(t, 60) * (drawn > 0.02 && drawn < 0.98 ? 1 : 0));
        g.restore();
        line(g, rim, 1, cabin);
        if (!light && flash > 0.01) glow(g, STOOL[0] - 4, -48, 54, [255, 246, 214], 0.34 * flash);

        // The strip comes out of the slot, waits to be looked at, and at last it sails down into the grass.
        const out = COMES(u)[0] * (PICTURE.wide + PICTURE.gap) + (u > FLASHES[3] ? 2.4 * PICTURE.gap * smooth((u - FLASHES[3] - 0.35) / 0.9) : 0);
        const sails = Math.min(1, Math.max(0, (u - FALLS) / (LIES - FALLS)));
        if (out > 0.2 && sails < 1) {
          g.save();
          g.beginPath();
          g.rect(-200, -130, sails > 0 ? 500 : 200 + SLOT.x - 1, 130 + FLOOR + 1);
          g.clip();
          const swing = Math.sin(sails * Math.PI * 2.4) * smooth(sails * 3);
          const bends = 0.03 * (out / STRIP.long) + 0.004 * often(t, 26);
          at(g, SLOT.x - 14 * smooth(sails * 2) - 6 * swing * sails, SLOT.y + 62 * sails ** 1.5, bends * (1 - sails) - 0.16 * swing * (1 - sails * 0.6), 1, () => {
            g.scale(1, 1 - 0.8 * smooth(sails * 1.3 - 0.3));
            g.translate(-out, 0);
            strip(g);
          });
          g.restore();
        }
        plate(g, steel, `M${SLOT.x - 2.4} ${SLOT.y - 16}H${SLOT.x + 3}V${SLOT.y + 16}H${SLOT.x - 2.4}Z`, 0.8);
        // Tall grass, in which all the others lie.
        grass(g, [[38, 13], [50, 16], [61, 12], [74, 17], [86, 13], [97, 15], [107, 11]], 5);
      },
    },
  };
};
