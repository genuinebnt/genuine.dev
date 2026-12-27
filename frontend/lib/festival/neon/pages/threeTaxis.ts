import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { stillAwake } from "./stillAwake";

/** Where the three stand in the rank, and how far each is from the kerb nearest to us: the smallest one is right in front of us. */
const [CAB, RICKSHAW, SKATES] = [{ x: 6, y: -9 }, { x: 85, y: -7 }, { x: 163, y: -0.6 }];
/** How deep the street is. */
const STREET = 13;
/** Every twenty seconds they believe that somebody has called: when they hear it, when the first one rolls, and when they give it up. */
const [ROUND, HEARS, ROLLS, GIVES_UP] = [20, 1.2, 2, 6.8];
/** Half a foot. */
const STEP = 11;
/** The two towers of the bridge, with how high each is, and where its road goes. */
const [TOWERS, ROAD] = [[[-112, 90], [248, 72]], -25] as const;

/** Topics: the rank at four in the morning. A cab, a rickshaw, and, ready to go like the other two, a pair of roller skates. */
export const threeTaxis: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, wash, rim, shell, steel, steelDark, screen, plate, street, shimmer, rain, shade, shine, glass, burns, pale, near, farSign, window: farLamp, hint, behind, TAU } = kit;
  const paint = wash(ink.amber, 0.86, 0.8);

  /** The sign that says one can be had: the same on all three. Only the one of the skates is a lamp to see by. */
  const sign = (g: Pen, isNearest = false) => {
    const box = "M-10 0L-8.4 -8.2Q-8.2 -9 -7.4 -9H7.4Q8.2 -9 8.4 -8.2L10 0Z";
    plate(g, isNearest ? glass(wash(ink.amber, 0.34), "#ffe6b0") : burns ? tone(light ? 0.7 : 0.62, ink.amber) : wash(ink.amber, 0.34), box, 1);
    for (let i = 0; i < 8; i++) fill(g, screen, `M${-4.8 + (i % 4) * 2.4} ${-6.8 + (i % 2 ? 2.4 : 0)}h2.4v2.4h-2.4Z`);
  };
  const cab = (g: Pen) => {
    line(g, steelDark, 1.6, "M-8 -38V-41M2 -38V-41");
    at(g, -3, -40.4, 0, 1, () => sign(g));
    plate(g, paint, "M-49 -10V-19Q-49 -23 -45 -23.6L-34 -25C-30 -33 -26 -38.4 -18 -38.4H9C16 -38.4 20 -33 26 -26L42 -23.4Q49 -22 49.6 -16V-10Q49.6 -7 47 -7H-47Q-49 -7 -49 -10Z", 1);
    fill(g, screen, "M-28.6 -25.6C-25 -32 -22.6 -35.4 -17 -35.4H-6V-25.6ZM-3 -35.4H8C13 -35.4 16.6 -31.4 21 -25.6H-3Z");
    line(g, tone(light ? 0.5 : 0.3, ink.wall), 1.6, "M-22 -28L-17 -33.4M3 -28L8 -33.4");
    for (let i = 0; i < 16; i++) fill(g, screen, `M${-32 + i * 4} ${i % 2 ? -18.4 : -21}h4v2.6h-4Z`);
    line(g, rim, 0.7, "M-4.5 -25V-8M25 -25.4L24 -8M-11 -15.4h3.4M18 -15.4h3.4");
    line(g, shell, 1.6, "M-49 -10.4H49.4");
    oval(g, wash(ink.lamp, 0.5, 0.7), 47, -18, 2, 3);
    oval(g, wash(ink.pink, 0.9, 0.8), -48, -18.4, 1.3, 2.6);
    for (const x of [-30, 30]) { oval(g, screen, x, -9.6, 9.8); oval(g, steel, x, -9.6, 5.4); oval(g, steelDark, x, -9.6, 1.8); }
  };
  /** The rickshaw has let its shafts down, and somebody sleeps in it; one sees the boots. */
  const rickshaw = (g: Pen, breath: number) => {
    line(g, steelDark, 2, "M2 -19L52 -1.4M46 -5.6l5 6");
    at(g, 0, -24, 0.12, 1, () => {
      // The boots, crossed, their heels on the board.
      for (const [x, y, isFar] of [[24, -6.4, true], [21, -3, false]] as const) at(g, x, y, 0.05 * breath + (isFar ? 0.12 : -0.06), 1, () => {
        line(g, wash(ink.violet, isFar ? 0.9 : 0.74, isFar ? 0.46 : 0.6), 5.6, "M-20 -1L-4 0");
        plate(g, isFar ? wash(ink.pink, 1, 0.52) : wash(ink.pink, 0.86, 0.72), "M-6 -3.4H.6C1.6 -8 1.6 -11 3.4 -13Q6 -14.4 7.2 -12C8 -8 7.4 -1 6.4 2.6H-6Z", 0.7);
        line(g, steelDark, 1.8, "M7.6 -12C8.6 -7 8 -1.4 6.8 3");
      });
      plate(g, wash(ink.cyan, 0.8, 0.58), "M-20 -2C-22 4 -18 9 -10 9H20L26 3V-1H-6L-10 -4Z", 0.9);
      const hood = `M-19 -3C-28 -24 ${-12 - breath} ${-40 - breath} 12 -36.4L15 -29C4 -28 -1 -20 -2 -6Z`;
      plate(g, wash(ink.violet, 0.72, 0.62), hood, 0.9);
      line(g, wash(ink.violet, 1, 0.44), 1, "M-17 -3C-22 -19 -12 -33 6 -35.4M-9 -4.4C-12 -17 -5 -28 10 -32.4");
      fill(g, screen, "M14 -29.4C4 -28 -.4 -20 -1.4 -6L4 -4C5 -17 9 -24 15.4 -27Z");
      at(g, -4, -36.6, -0.24, 0.86, () => sign(g));
    });
    oval(g, screen, 0, -14, 14.4);
    oval(g, light ? "#fbfbfd" : tone(0.1, ink.wall), 0, -14, 12.4);
    line(g, steel, 0.9, Array.from({ length: 6 }, (_, i) => `M${12.4 * Math.cos((i * TAU) / 12)} ${-14 + 12.4 * Math.sin((i * TAU) / 12)}L${-12.4 * Math.cos((i * TAU) / 12)} ${-14 - 12.4 * Math.sin((i * TAU) / 12)}`).join(""));
    oval(g, wash(ink.cyan, 0.9, 0.66), 0, -14, 2.8);
  };
  /** One skate, 29 long. `listens` is how far its tongue is up. */
  const skate = (g: Pen, isFar: boolean, turned: number, listens: number) => {
    const [leather, dark] = isFar ? [wash(ink.pink, 1, 0.56), wash(ink.pink, 1, 0.4)] : [wash(ink.pink, 0.86, 0.84), wash(ink.pink, 1, 0.6)];
    // The tongue is as good as an ear.
    at(g, 2, -24, -0.12 + 0.3 * listens, 1, () => {
      plate(g, dark, `M-5.4 4V${-7 - 4.6 * listens}Q0 ${-11 - 5 * listens} 5.4 ${-7 - 4.6 * listens}V4Z`, 0.7);
      line(g, shell, 1.4, `M-2.6 ${-5.4 - 4.6 * listens}H2.6`);
    });
    plate(g, leather, "M-12 -9.4C-13 -16 -11 -22 -11.4 -28.4Q-11.4 -30 -9.6 -30H1Q2.8 -30 3 -28L4 -21.4C7 -17.4 14 -17.6 16.4 -13Q17.4 -11 17 -9.4Z", 1);
    line(g, shell, 1.5, "M-11.8 -26.4H3M1.4 -19.6l4 -2.4M5 -17l3.4 -2.6M8.8 -15.6l2.6 -2.6");
    line(g, dark, 1.2, "M-11.6 -17Q-6 -18 -5 -10");
    plate(g, shell, "M-13 -10.6H17.4L16.6 -7.8H-12.4Z", 0.8);
    line(g, steelDark, 2.4, "M-7.4 -7.6V-4M10.4 -7.6V-4");
    fill(g, wash(ink.cyan, 0.9, 0.7), "M15.6 -8H20L19 -3.4Q17 -2.6 15.8 -4.4Z");
    for (const x of [-7.4, 10.4]) {
      oval(g, rim, x, -4, 4.4);
      oval(g, isFar ? wash(ink.cyan, 1, 0.5) : wash(ink.cyan, 0.8, 0.8), x, -4, 3.7);
      at(g, x, -4, turned, 1, () => line(g, shell, 0.9, "M-2.2 0H2.2M0 -2.2V2.2"));
    }
  };
  /** How high what the rain falls on is. */
  const lands = (x: number) => {
    const dx = x - CAB.x;
    if (dx > -20 && dx < 14) return CAB.y - 38.6;
    if (dx > -46 && dx < -34) return CAB.y - 24.4;
    if (dx > 27 && dx < 46) return CAB.y - 25;
    if (Math.abs(x - RICKSHAW.x) < 13) return RICKSHAW.y - 58;
    return -4 - 6 * Math.abs(Math.sin(x));
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, high] of TOWERS) {
            const cables = [1, 2, 3, 4, 5, 6, 7].flatMap((i) => [-1, 1].map((side) => `M${x} ${-high + 5 + i * 1.6}L${x + side * i * 19} ${ROAD}`));
            line(g, pale, 0.8, cables.join(""));
            fill(g, near, `M${x - 4} 0L${x - 1.8} ${-high}H${x + 1.8}L${x + 4} 0Z`);
          }
          fill(g, near, `M-330 ${ROAD}H230V${ROAD + 3.4}H-330Z`);
          // What the bridge has instead of stars.
          farSign(g, ink.cyan, `M-330 ${ROAD + 1.7}H230`, 1.3);
          for (const [x, high] of TOWERS) farSign(g, ink.pink, `M${x - 1.8} ${-high - 1}h3.6M${x - 2.4} ${-high + 14}h4.8M${x} ${-high - 1}v-4`);
        });
        street(g, STREET);
        shade(g, CAB.x, CAB.y + 0.4, 58);
        shade(g, RICKSHAW.x + 8, RICKSHAW.y + 0.4, 34);
        at(g, CAB.x, CAB.y, 0, 1, () => cab(g));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          for (let i = 0; i < 9; i++) {
            const there = i % 2 ? 1 : -1;
            const u = (((t / 60) * there + i * 0.231 + 1) % 1);
            oval(g, burns ? farLamp(ink.lamp, 0.55) : hint(i % 3 ? ink.wall : ink.pink, 0.5), -330 + 560 * u, ROAD - 1.4 - (i % 2) * 0.4, 1.5, 1);
          }
        });
        // What runs off the roof of the cab: along its edge, and then down.
        g.save();
        for (let i = 0; i < 7; i++) {
          const p = ((t / 60) * (34 + i * 3) + i * 0.37) % 1;
          const x = CAB.x + (i % 2 ? 26 + i * 1.7 : -34 - i * 2);
          g.globalAlpha = 0.8 * smooth(p / 0.2) * (1 - smooth((p - 0.8) / 0.2));
          line(g, light ? tone(0.5, [84, 104, 178]) : tone(0.6, [190, 204, 255]), 1, `M${x} ${CAB.y - 25 + 20 * p * p}v${1 + 3 * p}`);
        }
        g.restore();
        at(g, RICKSHAW.x, RICKSHAW.y, 0, 1, () => rickshaw(g, often(14)));
        rain(g, t, 22, 6, [-160, 140], lands);

        const listens = momentOf(s, [HEARS], GIVES_UP - HEARS, 0.35);
        /** How far one has rolled, that starts and gives up so much later than the other. */
        const rolled = (late: number) => STEP * smooth((s - ROLLS - late) / 0.9) * (1 - smooth((s - GIVES_UP - late * 0.5) / 1.5));
        const [first, second] = [rolled(0), rolled(1.2)];
        const { x, y } = SKATES;
        shade(g, x + 8 + first / 2, y, 30);
        shimmer(g, ink.amber, x + first, 15, [y - 9, y], t, burns ? 1 : 0.4);
        at(g, x + 19 + second, y - 5, 0, 1.1, () => skate(g, true, second / 4, listens));
        shine(g, x - 8 + first, y - 54, 48);
        at(g, x - 1 + first, y, 0, 1.24, () => {
          const leans = 0.05 * often(9) - 0.09 * Math.sin(Math.max(0, s - ROLLS) * 7) * Math.exp(-Math.max(0, s - ROLLS) * 0.9) * smooth((s - ROLLS) / 0.2);
          at(g, -6, -27, leans, 1, () => {
            line(g, steelDark, 1.4, "M0 0V-13");
            at(g, 0, -12.6, 0, 0.92, () => sign(g, true));
          });
          skate(g, false, first / 4, listens);
        });
      },
    },
  };
};
