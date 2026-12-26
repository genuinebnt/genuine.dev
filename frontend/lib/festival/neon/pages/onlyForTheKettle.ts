import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { stillAwake } from "./stillAwake";

/** Half a minute, from one cup to the next. */
const ROUND = 30;
/** When the plug of the city goes back in, and when it is out again. */
const [BACK_IN, OUT] = [18.2, 29];
/** The one hole both of them want, the place where the plug of the city hangs down from its hook when it is out, and that of the kettle. */
const [HOLE, CITY, KETTLE]: readonly Place[] = [[78, -46], [63, -44], [93, -44]];
/** How high those hooks are. */
const HOOKS = -71;
/** Where the one in slippers stands for the most part, and where the kettle and the cup do. */
const [STANDS, ON_RING, CUP]: readonly [number, Place, Place] = [114, [161, -34], [145, -32]];
/** The window, and behind it the towers of the city: from where, how wide, how high. */
const GLASS = "M-186 -20V-84Q-186 -90 -180 -90H18Q24 -90 24 -84V-20Z";
const TOWERS = [[-184, 24, 40, 0], [-162, 20, 58, 1], [-138, 28, 34, 0], [-112, 22, 64, 1], [-88, 26, 46, 0], [-60, 18, 52, 1], [-40, 26, 38, 0], [-12, 22, 56, 1], [8, 16, 30, 0]] as const;
/** The signs: which ink, and their tubes. */
const SIGNS: readonly (readonly ["pink" | "cyan" | "amber" | "lime", string])[] = [["pink", "M-118 -62v18M-115 -62v18"], ["cyan", "M-54 -66h8v8h-8Z"], ["lime", "M-158 -73l4.6 8h-9.2Z"], ["amber", "M-34 -52h14M-34 -49h9"], ["pink", "M-3 -70l4 5l4 -5"]];
/** Nothing here is within reach of one place: a few small steps in those slippers to the kettle, back to the plug, and then to the middle again. The second number counts the steps. */
const WALKS = waypoints([[11.2, STANDS, 0], [12.2, 129, 3], [15.9, 129, 3], [17, 100, 8], [18.4, 100, 8], [19.4, STANDS, 11]]);
/** The hand behind the back, when it is not just hanging there: to one plug, with it to the hole, and a little later the same with the other one. */
const HAND = waypoints([[17.1, 66, -42], [17.3, 66, -42], [BACK_IN, 81, -44.6], [27, 93, -41], [28.1, 93, -41], [OUT, 81, -44.6]]);
/** The other one at the kettle, and over the cup. */
const POURS = waypoints([[12.6, 161, -55], [13.6, 157, -57], [15.3, 157, -57], [15.9, 161, -55]]);
/** And from the middle of whoever it belongs to: down, to the cup, to the mouth, and down. */
const DRINKS = waypoints([[19.6, 7, -25], [20.5, 27, -36], [21.6, 13, -48], [23.8, 13, -48], [25, 18, -40], [26.4, 18, -40], [27.4, 27, -36], [28.6, 7, -25]]);

/** Graph: far too much hangs on one socket. A plug has been pulled out, only for a moment, only for the kettle. */
export const onlyForTheKettle: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, wash, rim, shell, shellDark, steelDark, screen, plate, neonTube, floor, shine, burns, pale, near, hint, window: farLamp, behind, dusk, skins, head, TAU } = kit;
  /** Just out of the shower, a towel round the hair. */
  const who: Head = { skin: skins.brown, hair: "kerchief", ink: wash(ink.cyan, 0.56, 0.62) };
  const [gown, gownDark] = [wash(ink.violet, 0.66, 0.66), wash(ink.violet, 0.9, 0.48)];
  const lit = burns ? farLamp(ink.lamp, 0.5) : hint(ink.amber, 0.5);

  /** A plug seen from its back, with the start of its cable. */
  const plug = (g: Pen, [x, y]: Place, colour: Rgb, size: number, turn = 0) => at(g, x, y, turn, size, () => {
    plate(g, wash(colour, 0.84, 0.76), "M-4.6 -4.2Q-4.6 -6 -2.8 -6H2.8Q4.6 -6 4.6 -4.2V3.2Q4.6 5 2.8 5H-2.8Q-4.6 5 -4.6 3.2Z", 0.9);
    line(g, wash(colour, 1, 0.5), 1, "M-2 -2.6H2M-2 0H2M-2 2.6H2");
  });
  /** The socket, an adapter in it, one in that, and so on. */
  const jungle = (g: Pen) => {
    // Cables go everywhere.
    for (const [ink0, path] of [[ink.lime, "M68 -28C56 -20 60 -2 40 -2.6H-30"], [ink.cyan, "M68 -18C52 -14 58 0 34 -1.6H-60"], [ink.pink, "M88 -28C104 -24 92 -4 110 -2.6H150"], [ink.amber, "M88 -18C98 -14 96 -1 120 -1.6H180"], [ink.cyan, "M78 -16C78 -6 70 -1.4 56 -2"]] as const) line(g, wash(ink0, 0.9, 0.5), 1.5, path);
    plate(g, shell, "M62 -37H94V-10H62Z", 1);
    plate(g, shell, "M70 -56H86V-36H70Z", 1);
    for (const [x, y] of [[69, -30], [78, -30.6], [87, -29.4], [69.6, -18], [78.4, -17.4], [87, -18.4]] as const) oval(g, shellDark, x, y, 4.6);
    plug(g, [69, -30], ink.lime, 0.86, 0.1);
    plug(g, [78.2, -30.6], ink.pink, 0.8, -0.06);
    plug(g, [87, -29.4], ink.cyan, 0.86, 0.12);
    plug(g, [69.6, -18], ink.cyan, 0.84, -0.1);
    plug(g, [78.4, -17.4], ink.violet, 0.84, 0.05);
    plug(g, [87, -18.4], ink.amber, 0.86, -0.12);
    // The hole that everything is about.
    oval(g, shellDark, HOLE[0], HOLE[1], 5.8);
    for (const dx of [-2.2, 2.2]) oval(g, screen, HOLE[0] + dx, HOLE[1], 1.1);
    for (const [x] of [CITY, KETTLE]) line(g, steelDark, 2, `M${x} ${HOOKS - 2}v3`);
  };
  const cable = (g: Pen, colour: Rgb, wide: number, [x0, y0]: Place, [x1, y1]: Place, to: Place) => line(g, wash(colour, 1, 0.56), wide, `M${x0} ${y0}Q${(x0 + x1) / 2} ${Math.max(y0, y1) + 4} ${x1} ${y1}Q${x1} ${(y1 + to[1]) / 2 + 5} ${to[0]} ${to[1] - 4}`);
  const cooker = (g: Pen) => {
    plate(g, wash(ink.cyan, 0.6, 0.44), "M136 0V-26H200V0Z", 0.9);
    line(g, rim, 0.7, "M168 -26V0M160 -15v5M176 -15v5");
    plate(g, shell, "M133 -30H203V-26H133Z", 0.9);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          dusk(g, GLASS, [-90, -20]);
          g.save();
          g.clip(new Path2D(GLASS));
          for (const [x, wide, high, isNear] of TOWERS) fill(g, isNear ? near : pale, `M${x} -18V${-20 - high}h${wide}V-18Z`);
          g.restore();
          line(g, near, 4.4, GLASS);
          line(g, near, 2.2, "M-82 -88V-20");
          line(g, near, 5, "M-192 -18H30");
        });
        floor(g);
        cooker(g);
        jungle(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // The page opens when the city is dark already: that is the point of it.
        const s = (t + 5) % ROUND;
        const isIn = s >= BACK_IN && s < OUT;
        /** Row by row, from the top, and later from the bottom. */
        const power = (row: number) => {
          const goes = smooth((s - 0.1 - (9 - row) * 0.36) / 0.9);
          return 1 - goes * (1 - smooth((s - BACK_IN - 0.3 - row * 0.36) / 0.9));
        };
        behind(g, () => {
          g.save();
          g.clip(new Path2D(GLASS));
          for (const [i, [x, wide, high]] of TOWERS.entries()) for (let row = 0; row * 6.2 < high - 6; row++) {
            const on = power(row);
            for (let place = 0; place * 5 < wide - 5; place++) {
              const isLit = (i * 7 + row * 5 + place * 3) % 4 !== 0;
              g.fillStyle = tone(light ? 0.24 : 0.07, ink.wall);
              g.fillRect(x + 2.6 + place * 5, -27 - row * 6.2, 2.6, 3.2);
              if (!isLit || on <= 0) continue;
              g.globalAlpha = on;
              g.fillStyle = lit;
              g.fillRect(x + 2.6 + place * 5, -27 - row * 6.2, 2.6, 3.2);
              g.globalAlpha = 1;
            }
          }
          for (const [i, [name, path]] of SIGNS.entries()) neonTube(g, ink[name], path, 0.8, 0.8 * power(4 + (i % 4)));
          g.restore();
        });

        /** What was pushed out swings from its hook until it is quiet. */
        const swings = (since: number) => (since < 0 ? 0 : Math.sin(since * 5) * Math.exp(-since * 0.55) * 0.34);
        const free = (hook: Place, since: number): Place => {
          const a = swings(since);
          const long = hook[1] - HOOKS;
          const falls = smooth(since / 0.35);
          return mix(HOLE, [hook[0] - long * Math.sin(a), HOOKS + long * Math.cos(a)], falls);
        };
        const [x, steps] = WALKS(s);
        const plugs = smooth((s - 16.3) / 0.8) * (1 - smooth((s - BACK_IN - 0.1) / 0.9)) + smooth((s - 27) / 0.9) * (1 - smooth((s - OUT - 0.1) / 0.9));
        const hand = mix([x - 13, -25], [HAND(s)[0], HAND(s)[1]], plugs);
        const sinceOut = (s - OUT + ROUND) % ROUND;
        const carried: Place = [hand[0] - 3, hand[1] - 1.4];
        const takesCity = smooth((s - 17.1) / 0.3);
        const takesKettle = smooth((s - 27.9) / 0.3);
        const city = isIn ? HOLE : mix(free(CITY, sinceOut), carried, takesCity * (s < BACK_IN ? 1 : 0));
        const kettle = isIn ? mix(free(KETTLE, s - BACK_IN), carried, takesKettle) : HOLE;
        cable(g, ink.amber, 2.6, [26, -76], [CITY[0], HOOKS], city);
        cable(g, ink.cyan, 1.7, [ON_RING[0] - 8, -29], [KETTLE[0], HOOKS], kettle);
        plug(g, kettle, ink.cyan, 0.98);
        plug(g, city, ink.amber, 1.3);

        // The only warm place, as long as there is current for it.
        const heats = smooth((s - 0.2) / 2.4) * (1 - smooth((s - BACK_IN) / 2.6));
        shine(g, ON_RING[0], ON_RING[1] + 2, 44, heats);
        oval(g, steelDark, ON_RING[0], -30.8, 11, 1.5);
        g.save();
        g.globalAlpha = heats;
        line(g, light ? "#ff8a5c" : "#ff9a6c", 1.6, `M${ON_RING[0] - 9.6} -31H${ON_RING[0] + 9.6}`);
        g.restore();

        const holds = smooth((s - 12.5) / 0.2) * (1 - smooth((s - 15.9) / 0.2));
        const pours = smooth((s - 13.4) / 0.6) * (1 - smooth((s - 15.2) / 0.6));
        const pouring = smooth((s - 11.5) / 1) * (1 - smooth((s - 15.95) / 0.6));
        const [ox, oy] = mix([x + DRINKS(s)[0], DRINKS(s)[1]], [POURS(s)[0], POURS(s)[1]], pouring);
        const boils = smooth((s - 4) / 6) * (1 - smooth((s - 13) / 3));
        const rattles = smooth((s - 9.6) / 0.8) * (1 - smooth((s - 12.4) / 0.3));
        // It turns about the hand that holds it.
        const tilt = -0.62 * pours;
        const kettlePlace: Place = mix(ON_RING, [ox - 21 * Math.sin(tilt), oy + 21 * Math.cos(tilt)], holds);
        const cupHeld = smooth((s - 20.4) / 0.2) * (1 - smooth((s - 27.3) / 0.2));
        const drinks = momentOf(s, [21.8], 1.7, 0.5);
        const empty = momentOf(s, [24.8], 1.5, 0.4);
        const cupPlace: Place = mix(CUP, [ox + 4, oy + 3], cupHeld);

        // Whoever it is has their back to it. Whatever has gone out there, it is not their fault.
        const taps = Math.max(0, Math.sin((t / 60) * TAU * 60)) * (1 - momentOf(s, [11.4], 17.6, 0.5));
        at(g, x, -0.6, 0, 1, () => {
          const lifts = 2.6 * Math.sin(steps * Math.PI);
          for (const [side, up] of [[-5, 0], [5, taps]] as const) {
            const raised = Math.max(0, side < 0 ? lifts : -lifts);
            line(g, who.skin.shade, 5, `M${side} -13V${-4 - raised}`);
            at(g, side - 4, -raised, -0.16 * up, 1, () => {
              plate(g, wash(ink.pink, 0.8, 0.7), "M-1.4 0V-2.6Q3 -7.6 10 -5.4Q13.6 -4 13.4 0Z", 0.8);
              oval(g, shell, 9, -5.4, 2.3);
            });
          }
          const breath = 0.5 * often(15);
          const backShoulder: Place = [-7, -41];
          // At rest the elbow is seen beside the gown: a hand alone would look out from behind it.
          const back = elbow(backShoulder, [hand[0] - x, hand[1]], 13.4, mix([-1, 0.3], [0, 1], plugs));
          line(g, gownDark, 6.8, `M${backShoulder}L${back}L${mix([hand[0] - x, hand[1]], back, 0.18)}`);
          oval(g, who.skin.skin, hand[0] - x, hand[1], 2.9);
          plate(g, gown, `M-13 -11C${-13 - breath} -26 -13 -38 -8 -43Q0 -46.6 8 -43C13 -38 ${14 + breath} -26 14 -11Q0 -7.6 -13 -11Z`, 0.9);
          line(g, gownDark, 1.1, "M5 -43L9 -27M9 -27L10 -10M-12.6 -27H12.8");
          line(g, wash(ink.pink, 0.8, 0.7), 2.4, "M-13 -26.4H13.4M8 -26L11 -18M8 -26L6 -18.6");
          fill(g, shell, "M-4 -44.6L6 -34L8 -43Z");
          at(g, 2.6 + 0.6 * drinks, -44.6, 0.05 * often(4) - 0.18 * drinks + 0.16 * empty, 1.05, () =>
            head(g, who, { gaze: [0.95 - 0.3 * empty, 0.15 + 0.7 * empty - 0.3 * drinks], open: blinks(t, 5.4) * (1 - 0.8 * drinks), brows: 1.6 * rattles + 1.4 * empty, says: 0.5 * drinks }));
          const [shoulder, own]: readonly Place[] = [[10, -39], [ox - x, oy]];
          // With the hand on the belt the elbow is out at the side; at the mouth it is below.
          const rests = smooth((own[1] - shoulder[1] + 6) / 14);
          const bent = elbow(shoulder, own, 13.4, mix([0.6, 1], [1, 0.4], rests));
          for (const [colour, wide] of [[gownDark, 8.4], [gown, 6.8]] as const) line(g, colour, wide, `M${shoulder}L${bent}L${mix(own, bent, 0.18)}`);
        });
        // The cup and the kettle are before the gown, and the hand is on their handles.
        for (let i = 0; i < 7; i++) {
          const p = ((t / 60) * 16 + i / 7) % 1;
          g.save();
          g.globalAlpha = 0.5 * boils * Math.sin(Math.PI * p);
          oval(g, light ? tone(0.22, ink.wall) : tone(0.42, [226, 220, 244]), kettlePlace[0] - 15 - 7 * p + 2 * Math.sin(i + p * 5), kettlePlace[1] - 15 - 22 * p, 2.4 + 4.4 * p);
          g.restore();
        }
        if (pours > 0.4) line(g, light ? tone(0.5, ink.cyan) : tone(0.6, ink.cyan), 1.5 * smooth((pours - 0.4) / 0.4), `M${kettlePlace[0] - 22.6} ${kettlePlace[1] - 3.4}Q${CUP[0] - 0.4} ${kettlePlace[1] - 2} ${CUP[0]} ${CUP[1] - 5}`);
        at(g, ...cupPlace, -0.9 * drinks - 0.5 * empty, 1, () => {
          line(g, wash(ink.pink, 1, 0.6), 1.6, "M4 -5.6q4 .4 3.4 3.2t-4 2.4");
          plate(g, wash(ink.pink, 0.72, 0.74), "M-4.6 -8.6H4.6L4 1.4H-4Z", 0.8);
        });
        at(g, ...kettlePlace, tilt, 1, () => {
          line(g, rim, 2, "M-8 -14C-7 -23 7 -23 8 -14");
          plate(g, wash(ink.pink, 0.9, 0.78), "M-10 -8L-17 -15.4L-14.6 -17L-9 -13Z", 0.8);
          plate(g, wash(ink.pink, 0.78, 0.7), "M-11 1C-13 -6 -10 -14 0 -14C10 -14 13 -6 11 1Q0 3 -11 1Z", 1);
          at(g, 0, -13.6 - 1.1 * rattles * Math.abs(Math.sin(s * 17)), 0.09 * rattles * Math.sin(s * 17), 1, () => {
            plate(g, wash(ink.pink, 0.9, 0.56), "M-6 0Q0 -4 6 0Z", 0.8);
            oval(g, rim, 0, -3.2, 1.4);
          });
        });
        oval(g, who.skin.skin, ox, oy - 0.6, 2.9);
      },
    },
  };
};
