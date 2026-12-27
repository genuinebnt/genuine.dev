import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { jointOf } from "../../joints";
import { seabed } from "./seabed";

/** The window of the house: its middle, and how large its glass is. */
const PANE = { x: 138, y: -43, r: 27 };
/** The class, as near to the window as each of them dares, never two of them at the same distance, and the teacher between them and the window. */
const CLASS = [[-46, -57], [6, -69], [40, -58], [-14, -33], [22, -38], [62, -29]] as const;
const TEACHER = { x: 84, y: -78 };
/** The second of every twenty at which she waves. */
const WAVES = 11.6;
/** Where the spoon is: in the soup, before her mouth, and in the air. */
const SPOON = waypoints([[-1.4, 126, -30], [-0.4, 134, -36], [1, 134, -36], [2, 141, -38], [2.6, 141, -38], [4, 126, -30], [7.2, 126, -30], [8.2, 134, -36], [9.2, 134, -36], [10.2, 126, -30], [WAVES, 126, -30], [WAVES + 0.6, 122, -41], [WAVES + 1.1, 125, -44], [WAVES + 1.6, 122, -41], [WAVES + 2.1, 125, -44], [14.6, 126, -30], [18.6, 126, -30], [19.6, 134, -36]]);

/** Wiki: the school of fish on an outing. Behind this glass, says the teacher, you see one that is feeding; please do not knock. */
export const classVisitsTheWindow: MakeOwnPage = (look) => {
  const kit = seabed(look);
  const { light, tone, wash, rim, soft, outlined, ball, tube, within, sea, bed, pebbles, reef, breath, shine, burns, pale, near, behind, skins, head, dark, mouthInk, ...ink } = kit;
  const [hull, hullDark, metal] = [wash([214, 222, 214], 0.94, 0.42), wash([170, 190, 190], 0.94, 0.3), wash(ink.brass, 0.8, 0.7)];
  const [scale, scaleDark, belly] = [wash([58, 158, 168], 0.86, 0.72), wash([38, 120, 142], 0.9, 0.6), wash([222, 242, 236], 0.96, 0.8)];
  const [robe, robeDark] = [wash(ink.violet, 0.82, 0.68), wash([104, 82, 168], 0.86, 0.6)];
  const [wool, woolDark] = [wash(ink.coral, 0.94, 0.8), wash([190, 78, 80], 0.94, 0.66)];
  const room = burns ? (light ? "#fdeccb" : "#f0cf98") : light ? tone(0.22, [214, 190, 146]) : tone(0.3, ink.brass);
  const her = { skin: skins.brown, hair: "bun", ink: wash([70, 52, 58], 0.94, 0.8) } as const;

  /** One of the class, 24 long, its nose to the right: they all wear the same. `says` is how far its mouth is open. */
  const pupil = (g: Pen, { says, open, wag }: { says: number; open: number; wag: number }) => {
    outlined(g, scaleDark, `M-8 0L-15 ${-5.4 + wag}Q-12.6 ${wag * 0.6} -15 ${5.4 + wag}Z`, 0.8);
    outlined(g, scaleDark, "M-4 -5.6Q0 -10.4 5 -9.4L4 -5.6Z", 0.7);
    const body = "M11 -.4C8 -6.6 -3 -8.4 -9 -.6C-3 7.4 7 6.8 11 1.4Z";
    outlined(g, scale, body, 0.85);
    within(g, body, () => {
      fill(g, belly, "M12 1C6 3.4 -2 3.6 -10 .4V9H12Z");
      line(g, scaleDark, 2, "M-1.4 -9Q-3 0 -1.6 8M-5.4 -8Q-6.6 0 -5.6 7");
    });
    line(g, rim, 0.85, body);
    outlined(g, scaleDark, `M0 2.4Q-4 ${4.6 + wag * 0.6} -5.4 ${2.4 + wag}Q-3 .8 0 2.4Z`, 0.6);
    ball(g, "#ffffff", 5.6, -1.6, 2.7, 2.7, 0, 0.6);
    eyes(g, [[6.4, -1.4]], 1.45, open, dark);
    if (says > 0.1) ball(g, mouthInk, 10.6, 1.4, 0.8 + 0.6 * says, 0.7 + 1.3 * says, 0, 0.6);
    else line(g, rim, 0.8, "M10.8 1Q9.2 2.6 7.8 2");
  };
  /** The teacher, 38 long, looks at the class and shows with a fin what there is to be seen. */
  const teacher = (g: Pen, { says, open, wag, shows }: { says: number; open: number; wag: number; shows: number }) => {
    outlined(g, robeDark, `M13 0L25 ${-8 + wag}Q21 ${wag * 0.6} 25 ${8 + wag}Z`, 0.9);
    outlined(g, robeDark, "M8 -8.6Q0 -17 -9 -13.4L-7 -8Z", 0.8);
    const body = "M-17 -.6C-13 -10 5 -13.6 15 -1C5 11 -11 10.4 -17 2Z";
    outlined(g, robe, body);
    within(g, body, () => { fill(g, belly, "M-18 2C-8 6 4 6 16 .6V14H-18Z"); line(g, robeDark, 0.8, "M2 -4q1.6 1.4 0 3M6 -5q1.6 1.4 0 3M4 .4q1.6 1.4 0 3M9 -2.4q1.4 1.2 0 2.6"); });
    line(g, rim, 0.9, body);
    ball(g, "#ffffff", -9.4, -2.6, 3.5, 3.5, 0, 0.7);
    eyes(g, [[-10.2, -2.4]], 1.7, open, dark);
    line(g, metal, 1.1, "M-13.8 -2.8a4.4 4.4 0 1 0 8.8 0a4.4 4.4 0 1 0 -8.8 0M-5 -3.4L1 -5");
    if (says > 0.1) ball(g, mouthInk, -16, 2, 0.9 + 0.5 * says, 0.8 + 1.3 * says, 0, 0.6);
    else line(g, rim, 0.9, "M-16.4 1.6Q-14 3.4 -12 2.6");
    // With its fin, which is broad and has rays, it points behind itself, towards the glass.
    at(g, 0.6, 3.4, 0.94 - 0.42 * shows, 1, () => { outlined(g, robeDark, "M-1.4 -1.6Q6 -5.4 16.4 -3.6Q12.6 -1.6 13 .6Q9.8 1 9.8 3.4Q6.6 3.4 5.8 5.8Q.4 4.8 -1.4 2Z", 0.8); line(g, rim, 0.5, "M3 -1.2L11 -2.2M3 .4L9 .6M2.4 2L5.6 3.4"); });
  };
  /** A stem of the forest far away, with leaves to both of its sides. */
  const stem = (g: Pen, colour: string, x: number, high: number, sway: number) => {
    const bend = (k: number) => x + sway * k * k + 3 * Math.sin(k * 5 + x);
    line(g, colour, 1.6, `M${Array.from({ length: 13 }, (_, i) => `${bend(i / 12)} ${(-high * i) / 12}`).join("L")}`);
    for (let y = 9; y < high; y += 9) {
      const [k, side] = [y / high, (y / 9) % 2 ? 1 : -1];
      fill(g, colour, `M${bend(k)} ${-y}Q${bend(k) + side * 8} ${-y - 12} ${bend(k) + side * 15} ${-y - 9}Q${bend(k) + side * 8} ${-y - 3} ${bend(k)} ${-y}Z`);
    }
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-196, 24], [-40, 30], [84, 18]]);
          fill(g, near, "M-345 0V-5Q-200 -9 -60 -5T276 -6V0Z");
        });
        bed(g, 7);
        // A house that was once a boiler, with a chimney.
        outlined(g, hullDark, "M182 -78V-91H193V-74Z");
        outlined(g, metal, "M180 -90H195V-94H180Z", 0.8);
        outlined(g, hullDark, "M88 .6L92 -7H206L210 .6Z");
        const wall = "M94 -7V-50C94 -76 114 -88 149 -88C184 -88 204 -76 204 -50V-7Z";
        outlined(g, hull, wall, 1.1);
        within(g, wall, () => {
          fill(g, hullDark, "M188 -90C198 -70 196 -30 190 0H210V-90Z");
          line(g, soft, 0.8, "M92 -64Q149 -72 206 -64M178 -68V-6");
          for (let x = 99; x < 204; x += 9) oval(g, soft, x, -65 - 3.4 * Math.sin(((x - 94) / 110) * Math.PI) - 3, 0.7);
        });
        line(g, rim, 1.1, wall);
        // The door, round and with a wheel, for behind it there is air.
        outlined(g, hullDark, "M182 -6V-34Q182 -40 189 -40Q196 -40 196 -34V-6Z", 0.8);
        line(g, metal, 1.4, "M185.4 -22a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M185.4 -22H192.6M189 -25.6V-18.4");
        reef(g, 214, 1, 17, 1, ink.pink);
        reef(g, 92, 1, 12, 3, ink.brass);
        pebbles(g, 6, 0.6, 58, 11);
        shine(g, PANE.x, PANE.y, 58);
        oval(g, rim, PANE.x, PANE.y, PANE.r + 5.4);
        oval(g, metal, PANE.x, PANE.y, PANE.r + 4.4);
        for (let i = 0; i < 12; i++) oval(g, rim, PANE.x + (PANE.r + 2.4) * Math.cos((i / 12) * TAU + 0.26), PANE.y + (PANE.r + 2.4) * Math.sin((i / 12) * TAU + 0.26), 0.9);
        oval(g, rim, PANE.x, PANE.y, PANE.r + 0.8);
        oval(g, room, PANE.x, PANE.y, PANE.r);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          for (const [x, high, late] of [[-262, 108, 0], [-214, 122, 1.4], [-168, 100, 2], [-140, 122, 3.1], [-92, 114, 0.6], [214, 120, 2.6]] as const) stem(g, late % 1.2 > 0.5 ? near : pale, x, high, 12 * often(2, late));
        });
        breath(g, t, 187.5, -94, 26, { count: 2, rounds: 8, r: 2 });

        const [spoonX, spoonY] = SPOON(s);
        const eats = momentOf(s, [2], 0.5, 0.16);
        const waves = momentOf(s, [WAVES], 2.4, 0.4);
        const caught = 1 - smooth((s - 1.2) / 0.5) + momentOf(s, [8.2], 1, 0.3) + smooth((s - 19.4) / 0.4);
        const circle = `M${PANE.x - PANE.r} ${PANE.y}a${PANE.r} ${PANE.r} 0 1 0 ${2 * PANE.r} 0a${PANE.r} ${PANE.r} 0 1 0 ${-2 * PANE.r} 0Z`;
        within(g, circle, () => {
          // Her lamp, her chair, she herself, and what she is having.
          line(g, rim, 0.9, "M130 -72V-64");
          outlined(g, metal, "M124.4 -60Q125 -64.6 130 -64.6Q135 -64.6 135.6 -60Z", 0.8);
          oval(g, burns ? "#fff4d6" : wash([255, 246, 220], 1, 0.6), 130, -59.6, 2.4, 1.6);
          outlined(g, wash([176, 128, 82], 0.9, 0.7), "M156 -14V-44Q156 -47 159 -47Q162 -47 162 -44V-14Z", 0.8);
          const breathes = 0.4 * often(18);
          outlined(g, wool, `M134 -14C133 -26 136 -${36 + breathes} 143 -${36.4 + breathes}H149C157 -${35 + breathes} 159 -26 158 -14Z`);
          line(g, woolDark, 1, "M138 -20H155M138 -24.6H155.6");
          at(g, 145.6, -36 - breathes, -0.04 - 0.05 * eats, 1.06, () => head(g, her, { gaze: [-1, eats * 0.4 + 0.1], open: Math.min(blinks(t, 5.4), 1 - 0.7 * eats) * (1 + 0.24 * caught), says: 0.8 * caught * (1 - waves) + 0.5 * eats, laughs: 0.6 * waves, brows: 1.6 * caught + waves }));
          fill(g, wash([206, 166, 116], 0.94, 0.8), "M108 -22H172V-10H108Z");
          line(g, rim, 0.8, "M108 -22H172");
          outlined(g, light ? "#ffffff" : wash([236, 240, 246], 1, 0.86), "M117.6 -28H134.4Q133.6 -22 126 -22Q118.4 -22 117.6 -28Z", 0.8);
          for (const late of [0, 0.5]) {
            const up = ((t / 60) * 14 + late) % 1;
            line(g, `rgba(${light ? "150,170,180" : "255,250,236"},${0.5 * Math.sin(up * Math.PI)})`, 0.9, `M${123 + late * 7} ${-30 - 9 * up}q2 -2 0 -4t0 -4`);
          }
          const hand: Place = [spoonX + 5, spoonY + 2.6];
          const elbow = jointOf([152, -28], hand, 13.6, 13.6, -1);
          line(g, rim, 6.2, `M152 -28L${elbow}L${hand}`);
          line(g, woolDark, 4.8, `M152 -28L${elbow}L${hand}`);
          line(g, rim, 2, `M${hand}L${spoonX} ${spoonY}`);
          line(g, wash([206, 214, 222], 1, 0.9), 1, `M${hand}L${spoonX} ${spoonY}`);
          ball(g, wash([206, 214, 222], 1, 0.9), spoonX - 1, spoonY, 2.3, 1.5, -0.2, 0.7);
          ball(g, her.skin.skin, hand[0], hand[1], 2.8, 2.6, 0, 0.7);
        });
        // The glass is thick, and a little light lies on it.
        line(g, light ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.4)", 2, `M${PANE.x - 21} ${PANE.y - 8}A22.6 22.6 0 0 1 ${PANE.x - 9} ${PANE.y - 20.6}`);

        const gone = (late: number) => smooth((s - WAVES - 0.5 - late * 0.02) / 0.34) * (1 - smooth((s - WAVES - 2.6 - late * 0.26) / 1.5));
        const gasps = Math.max(momentOf(s, [8], 1.3, 0.3), 1 - smooth((s - 2.2) / 0.4), smooth((s - 19.2) / 0.5));
        const tilts = momentOf(s, [3.4], 3.2, 0.5) + 0.6 * momentOf(s, [16.4], 1.8, 0.5);
        CLASS.forEach(([x, y], i) => {
          const away = gone(i);
          const dreams = i === 3 ? 1 : 0;
          at(g, x - 34 * away, y + 1.6 * often(5 + (i % 3), i * 1.9) - 6 * away * (i % 2 ? 1 : -1), (dreams ? -0.42 : -0.02) + (dreams ? 0 : 0.3 * tilts) - 0.2 * away, i > 2 ? 1.16 : 1.04, () =>
            pupil(g, { says: dreams ? 0.3 : gasps * (0.7 + 0.3 * Math.sin(i * 2.3)) + 0.8 * momentOf(s, [WAVES + 0.4], 0.9, 0.2), open: blinks(t, 3 + ((i * 1.7) % 9)), wag: (1.4 + 2.4 * momentOf(s, [WAVES + 0.4], 1, 0.3)) * often(56 + (i % 3) * 5, i * 2) }));
        });
        // What the last one of them looks at.
        breath(g, t, -2, -46, 44, { count: 1, rounds: 6, r: 1.9 });
        const talks = momentOf(s, [3.2, 14.8], 4.2, 0.4);
        const flees = gone(1) * 0.5;
        at(g, TEACHER.x - 12 * flees, TEACHER.y + 1.8 * often(6, 1), 0.04 * often(6) + 0.1 * talks * often(20), 0.92, () => teacher(g, { says: talks * (0.5 + 0.5 * often(110)), open: blinks(t, 10.6), wag: 1.6 * often(40), shows: 0.5 + 0.5 * talks * (0.6 + 0.4 * often(24)) }));
      },
    },
  };
};
