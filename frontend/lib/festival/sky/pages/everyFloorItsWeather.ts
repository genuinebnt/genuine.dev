import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { aloft, reaches, type Puff } from "./aloft";

const ROUND = 20;
/** The three balconies, from the top down, and the walls of the house. */
const [TOP, MIDDLE, LOW] = [-64, -40, -5];
const [WALL, WIDE] = [48, 42];
/** The layer of cloud in which the middle floor is. */
const FOG: readonly Puff[] = [[-32, -46, 14, 6.4], [-16, -47, 19, 10.4], [6, -51, 17, 11], [26, -47, 21, 11.4], [48, -51, 18, 10], [68, -47, 20, 11.6], [90, -50, 16, 9.6], [105, -46, 15, 7], [30, -42, 50, 5.6], [84, -43, 30, 5]];
/** Where the umbrella is, and the glass is emptied straight over it. */
const UNDER = 18;
/** So far from the wall the deck chair stands. */
const LIES = 8;
/** All of it stands so far to the right: on a large card what is left of it fades away. */
const ASIDE = 27;

/** Topics: a tall narrow house goes right through the clouds. On the top floor they are lying in a deck chair, and on the lowest it pours. */
export const everyFloorItsWeather: MakeOwnPage = (look) => {
  const { ink, light, tone, pick, wash, rim, white, shade, plate, cloud, bank, lantern, glass, pale, near, behind, skins, head } = aloft(look);
  const [back, front] = [bank(41, 12, false), bank(23, 8, true)];
  const [above, below] = [skins.tan, skins.fair];
  const water = light ? tone(0.86, ink.sky) : tone(0.72, [150, 184, 240]);
  const juice = wash([222, 88, 128], 0.84, 0.8);
  const [umbrella, umbrellaDark] = [wash(ink.coral, 0.88, 0.74), wash(ink.coral, 1, 0.54)];
  const coat = { ink: wash(ink.gold, 0.9, 0.72), dark: wash(ink.gold, 1, 0.52) };
  const cloth = wash(ink.teal, 0.72, 0.6);
  const q = seeded(77);
  const drops = Array.from({ length: 48 }, () => ({ x: -38 + 154 * q(), late: q(), often: Math.round(70 + 23 * q()), short: 3.4 + 2 * q() }));

  const rail = (g: Pen, y: number, from: number, high: number) => {
    let posts = "";
    for (let x = from + 1; x < WALL; x += 7.8) posts += `M${x} ${y}V${y - high}`;
    line(g, rim, 0.7, posts);
    line(g, rim, 1.5, `M${from} ${y - high}H${WALL}`);
  };
  const floorOf = (g: Pen, y: number, from: number) => {
    plate(g, white, `M${from - 2} ${y}H${WALL + 1}V${y + 2.6}H${from - 2}Z`, 0.7);
    line(g, rim, 0.8, `M${WALL} ${y + 9}L${WALL - 12} ${y + 2.6}`);
  };
  const door = (g: Pen, y: number, high: number, lit: string) => plate(g, lit, `M${WALL + 4} ${y}V${y - high + 4}Q${WALL + 4} ${y - high} ${WALL + 9} ${y - high}Q${WALL + 14} ${y - high} ${WALL + 14} ${y - high + 4}V${y}Z`, 0.6);
  const pane = (g: Pen, x: number, y: number, lit: string) => {
    plate(g, lit, `M${x} ${y}V${y - 10}Q${x} ${y - 13.4} ${x + 4.6} ${y - 13.4}Q${x + 9.2} ${y - 13.4} ${x + 9.2} ${y - 10}V${y}Z`, 0.6);
    line(g, rim, 0.5, `M${x + 4.6} ${y}V${y - 13.4}`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, high, w] of [[-166, 44, 7], [-152, 62, 5], [-90, 54, 6], [-74, 34, 8]] as const) fill(g, pale, `M${x - w} 4Q${x - w * 0.5} ${-high * 0.6} ${x} ${-high}Q${x + w * 0.5} ${-high * 0.6} ${x + w} 4Z`);
        });
        back(g);
        g.save();
        g.translate(ASIDE, 0);
        const unlit = light ? tone(0.26, ink.teal) : tone(0.2, ink.teal);
        // The house: it has a foot somewhere, but nobody on the top floor has ever seen that.
        plate(g, shade, `M${WALL + WIDE - 8} -87H${WALL + WIDE}V4H${WALL + WIDE - 8}Z`, 0.7);
        plate(g, white, `M${WALL} -87H${WALL + WIDE - 8}V4H${WALL}Z`, 0.7);
        plate(g, wash(ink.coral, 0.4, 0.4), `M${WALL + 25} -87V-94.4H${WALL + 31}V-87Z`, 0.6);
        plate(g, wash(ink.coral, 0.76, 0.62), `M${WALL - 3} -86.4L${WALL + 3} -91.6H${WALL + WIDE - 4}L${WALL + WIDE + 3} -86.4Z`, 0.7);
        for (const y of [TOP, MIDDLE]) line(g, rim, 0.6, `M${WALL} ${y + 1.4}H${WALL + WIDE}`);
        door(g, TOP, 19, unlit);
        pane(g, WALL + 19.6, TOP - 5, unlit);
        door(g, LOW, 25, glass(unlit, tone(0.3, ink.teal)));
        pane(g, WALL + 19.6, LOW - 8, unlit);
        for (const y of [TOP, MIDDLE, LOW]) floorOf(g, y, -3);
        g.restore();
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // Of the three layers far away the middle one goes to and fro.
        const layer = (y: number, dx: number, colour: string, puffs: readonly Puff[]) => {
          g.fillStyle = colour;
          g.beginPath();
          for (const [x, dy, w, h = w] of puffs) {
            g.moveTo(x + dx + w, y + dy);
            g.ellipse(x + dx, y + dy, w, h, 0, 0, TAU);
          }
          g.fill();
        };
        layer(-46, 0, pale, [[-184, 0, 20, 2.6], [-166, -1.4, 13, 3.6]]);
        layer(-28, 9 * often(2), near, [[-142, 0, 26, 3], [-124, -2, 14, 4.4], [-104, 0, 19, 3]]);
        layer(-14, 0, pale, [[-82, 0, 24, 3.4], [-64, -1.6, 15, 4.6]]);

        g.save();
        g.translate(ASIDE, 0);
        // The top floor: one lies in a deck chair, and of the rest of the world nothing is known.
        const pours = momentOf(s, [18.4], 3, 0.8) + momentOf(s, [-1.6], 3, 0.8);
        g.save();
        g.translate(-LIES, 0);
        line(g, wash(ink.gold, 1, 0.56), 1.5, `M10 ${TOP}L32 ${TOP - 15}M18 ${TOP - 5.6}L30 ${TOP}M46.6 ${TOP}L22 ${TOP - 11}M34 ${TOP - 9}L48.4 ${TOP - 21.6}`);
        line(g, cloth, 3.4, `M12.6 ${TOP - 7.4}Q24 ${TOP - 3} 34 ${TOP - 9}T47.4 ${TOP - 20.4}`);
        // Legs, shorts, shirt, and a face that wears sunglasses and is content.
        line(g, above.skin, 4.4, `M28 ${TOP - 8.6}L15.4 ${TOP - 10.4}`);
        line(g, wash(ink.line, 0.6, 0.44), 6, `M31 ${TOP - 9.4}L24.6 ${TOP - 9}`);
        const breathes = 0.5 * often(16);
        fill(g, light ? tone(0.44, ink.coral) : tone(0.66, [226, 190, 180]), `M29 ${TOP - 6}Q28 ${TOP - 14 - breathes} 34 ${TOP - 17.4 - breathes}Q37 ${TOP - 20.6} 40.4 ${TOP - 21}L45.4 ${TOP - 15.4}Q38 ${TOP - 8} 29 ${TOP - 6}Z`);
        at(g, 42, TOP - 20.4, 0.42 + 0.03 * often(8), 0.64, () => {
          head(g, { skin: above, hair: "crop", ink: pick("#4a3630", "#3a2e30") }, { gaze: [-0.7, 0], laughs: 0.4 });
          line(g, "#2b2c3a", 1, "M-8.6 -8.6H7.6");
          for (const x of [-5.4, 1.4]) { oval(g, "#2b2c3a", x, -7.6, 2.9, 2.6); line(g, "#ffffff", 0.7, `M${x - 1.4} -8.6l1.2 -.7`); }
          fill(g, wash(ink.gold, 0.76, 0.74), "M-7.6 -14.6C-7.4 -23.6 7.4 -23.6 7.6 -14.6Z");
          line(g, wash(ink.coral, 1, 0.7), 1.8, "M-7.4 -15.8Q0 -17.2 7.4 -15.8");
          line(g, wash(ink.gold, 1, 0.6), 2.4, "M-13 -13.4Q0 -16 13 -13.4");
        });
        // The two feet. A toe moves when the thought is a pleasant one.
        for (const [i, x] of [12.4, 16.8].entries()) at(g, x, TOP - 11.4, (i ? 0.16 : -0.14) + 0.07 * often(20, i * 2), 1, () => {
          fill(g, above.skin, "M-1.7 3Q-2.6 -2 -2.3 -5.4H2Q2.4 -2 1.6 3Q0 4.4 -1.7 3Z");
          for (const [k, r] of [1.25, 0.95, 0.85, 0.8].entries()) oval(g, above.skin, (i ? -1.7 : 1.7) + (i ? 1.25 : -1.25) * k, -6 + 0.32 * k, r * 0.8, r);
          oval(g, above.shade, 0, 1.4, 1.1, 1);
        });
        g.restore();
        rail(g, TOP, -3, 9.4);

        // Over the side goes what was left in the glass. It has a long way, and the middle of that is fog.
        const falls = s < 10 ? s + 0.9 : s - 19.1;
        const [above1, below1] = [TOP - 2 + 34 * smooth((falls - 1.1) / 0.7), TOP - 2 + 34 * Math.min(1, Math.max(0, falls / 0.6)) ** 2];
        const gulp = () => {
          if (falls <= 0 || below1 - above1 < 0.4) return;
          const [x, long] = [UNDER - 2.4, below1 - above1];
          fill(g, juice, `M${x - 0.5} ${above1}Q${x + 0.9 * Math.sin(t * 9)} ${above1 + long * 0.5} ${x - 1.5} ${below1 - 1.4}Q${x} ${below1 + 1.4} ${x + 1.5} ${below1 - 1.4}Q${x + 1.6 + 0.9 * Math.sin(t * 9)} ${above1 + long * 0.5} ${x + 0.5} ${above1}Z`);
        };
        gulp();

        // The middle floor: a lantern that looks for the door.
        const [lx, ly] = [22 + 15 * often(3, 1.2), MIDDLE - 17 + 1.6 * often(7)];
        const drifts = FOG.map(([x, y, w, h = w], i): Puff => [x + 7 * often(2, i * 0.4), y + 0.8 * often(5, i * 1.9), w, h + 0.7 * often(4, i)]);
        cloud(g, drifts, 1.8, 0.45);
        // What is in the fog one sees only as much as the fog lets one.
        g.globalAlpha = 0.3;
        rail(g, MIDDLE, -3, 11);
        g.globalAlpha = 0.66;
        at(g, lx, ly, 0.12 * Math.cos((t / 60) * TAU * 3 + 1.2), 1, () => lantern(g, 0, 0, 0, false, 1.05));
        g.globalAlpha = 1;

        // The lowest floor, and what falls on it.
        for (const { x, late, often, short } of drops) {
          const p = ((t / 60) * often + late) % 1;
          const over = Math.abs(x - UNDER) < 14 ? -34 + ((x - UNDER) / 14) ** 2 * 7 : x > -3 && x < WALL ? LOW : x > WALL && x < WALL + WIDE ? null : 2;
          if (over === null) continue;
          const y = -38 + p * (over + 38);
          g.globalAlpha = (light ? 0.9 : 0.75) * Math.min(1, p * 5);
          line(g, water, 1, `M${x} ${Math.max(-38, y - short)}V${y}`);
          if (p > 0.84 && over < 0) line(g, water, 0.7, `M${x - 1} ${over - 0.8}l${-10 * (p - 0.8)} -1.6M${x + 1} ${over - 0.8}l${10 * (p - 0.8)} -1.6`);
        }
        g.globalAlpha = 1;
        // Somebody is out in it all the same, and now and then something else comes down than rain.
        const looksUp = momentOf(s, [1.4], 4.4, 0.6);
        at(g, UNDER, LOW, 0, 0.66, () => {
          for (const k of [-1, 1]) {
            fill(g, wash(ink.leaf, 0.9, 0.62), `M${k * 3.8 - 3} -9H${k * 3.8 + 3}V-3Q${k * 3.8 + 4 + k} 0 ${k * 3.8 + 3 + k} .4H${k * 3.8 - 3 + k}Q${k * 3.8 - 4 + k} 0 ${k * 3.8 - 3} -3Z`);
          }
          const body = "M-10 -8C-10.4 -18 -9.4 -27 -4.6 -29H4.6C9.4 -27 10.4 -18 10 -8Z";
          fill(g, coat.ink, body);
          line(g, coat.dark, 0.9, `${body}M0 -28V-9`);
          at(g, 0, -29.4, -0.1 * looksUp, 1, () => head(g, { skin: below, hair: "short", ink: pick("#a5623a", "#a86f4c") }, { gaze: mix([0, 0.3], [-0.2, -1], looksUp), says: 0.7 * looksUp, brows: looksUp }));
          const [joint, hand] = reaches([8, -25], mix([5, -17], [11, -20], looksUp), 9, -1);
          at(g, ...hand, 0.42 * looksUp, 1, () => {
            line(g, rim, 1.3, "M0 3V-37");
            fill(g, umbrellaDark, "M-21 -16C-20 -39 20 -39 21 -16Q17.4 -20 14 -16.4Q10.6 -20 7 -16.4Q3.4 -20 0 -16.4Q-3.4 -20 -7 -16.4Q-10.6 -20 -14 -16.4Q-17.4 -20 -21 -16Z");
            fill(g, umbrella, "M-21 -16C-20 -39 20 -39 21 -16Q17.4 -20 14 -16.4C12 -28 6 -33 0 -33.4C-6 -33 -12 -28 -14 -16.4Q-17.4 -20 -21 -16Z");
            fill(g, umbrella, "M-7 -16.4C-6 -27 -3 -32 0 -33.4C3 -32 6 -27 7 -16.4Q3.4 -20 0 -16.4Q-3.4 -20 -7 -16.4Z");
            line(g, rim, 0.9, "M-21 -16C-20 -39 20 -39 21 -16M0 -33.4V-37");
          });
          line(g, coat.dark, 6, `M8 -25L${joint}L${mix(hand, joint, 0.2)}`);
          line(g, coat.ink, 5, `M8 -25L${joint}L${mix(hand, joint, 0.2)}`);
          oval(g, below.skin, ...hand, 2.7);
        });
        rail(g, LOW, -3, 9);

        // An arm holds a glass, its elbow on the rail, and empties it over the side.
        const shoulder: Place = [40 - LIES, TOP - 16];
        const [elbow, hand] = reaches(shoulder, mix([28 - LIES, TOP - 15], [UNDER - 0.4, TOP - 5.4], pours), 9, -1);
        g.save();
        g.beginPath();
        g.rect(UNDER - 20, -37, 40, 12);
        g.clip();
        gulp();
        g.restore();
        // It jumps off the umbrella to both sides.
        for (const k of [-1.4, -0.8, 0.9, 1.5]) {
          const age = (falls - 0.62 - 0.12 * Math.abs(k)) / 0.8;
          if (age > 0 && age < 1) oval(g, juice, UNDER - 2.4 + 9 * k * age, -32 - 9 * age + 17 * age * age, 1.1 * (1 - 0.5 * age));
        }
        line(g, above.shade, 4.6, `M${shoulder}L${elbow}L${hand}`);
        line(g, above.skin, 3.8, `M${shoulder}L${elbow}L${hand}`);
        oval(g, above.skin, ...hand, 2.3, 2.1);
        at(g, hand[0] - 1, hand[1] - 0.4, -2.1 * pours * smooth(pours), 1, () => {
          plate(g, light ? "rgba(255,255,255,.8)" : "rgba(170,196,236,.4)", "M-2.4 -4.6L-1.8 3H1.8L2.4 -4.6Z", 0.5);
          if (pours < 0.8) fill(g, juice, "M-2.1 -2.2L-1.7 2.6H1.7L2.1 -2.2Z");
          line(g, wash(ink.coral, 1, 0.8), 0.6, "M.6 1.6L2.6 -7");
          for (const [wide, colour] of [[2, above.shade], [1.3, above.skin]] as const) line(g, colour, wide, "M2.8 -1.4H.6M2.8 .2H.4M2.6 1.8H.6");
        });
        g.restore();
        front(g, 5 * often(1));
      },
    },
  };
};
