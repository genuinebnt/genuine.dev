import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { outThere } from "./outThere";

/** The small planet, and the ring round it on which everything comes out: how wide and how deep that is, and how it leans. */
const [PLANET, RING, LEANS] = [{ x: 62, y: -42, R: 21 }, { rx: 52, ry: 11 }, -0.07];
/** Where the traveller stands, and where on the ring he has a look at what goes by. */
const [TRAVELLER, LOOKS_AT] = [150, 0.62];
/** What is on the ring, one after the other. Every other one is red. */
const BAGS = ["red", "hat", "red", "bass", "red", "satchel"] as const;
/** The ships far behind: where each stands, how large it is, and whether it is one of the nearer ones. */
const FINS = [[-300, 1.1, false], [-250, 1.5, false], [-96, 0.9, false], [-60, 0.62, true], [176, 0.66, false]] as const;
type Bag = (typeof BAGS)[number];
/** Seconds from one to the next. */
const NEXT = 60 / BAGS.length;

/** Series: the suitcases of all who have landed go round and round on the ring. His is never the next one. */
export const lastSuitcase: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, plate, dust, pale, near, behind, brightEdge, shine, glass, ground, dark, ...ink } = outThere(look);
  const [skin, skinDark] = [wash(ink.teal, 0.62, 0.74), wash(ink.teal, 0.82, 0.56)];
  const [coat, coatDark, scarf] = [wash(ink.sand, 0.82, 0.78), wash(ink.sand, 1, 0.62), wash(ink.violet, 0.8, 0.8)];
  const brown = pick("#a8765a", "#8f6a58");

  /** Each stands with its foot at 0, 0. The three red ones are not the same, if one looks twice. */
  const bags: Record<Bag, (g: Pen, which: number) => void> = {
    red: (g, which) => {
      line(g, steelDark, 1.4, "M-3.6 -15.4V-18.6H3.6V-15.4");
      plate(g, wash(ink.coral, 0.96, 0.84), "M-11.4 -1.4V-13.4Q-11.4 -15.6 -9.2 -15.6H9.2Q11.4 -15.6 11.4 -13.4V-1.4Q11.4 0 9.8 0H-9.8Q-11.4 0 -11.4 -1.4Z");
      if (which === 0) line(g, shell, 1.4, "M-6.4 -15V-.6M6.4 -15V-.6");
      if (which === 1) { oval(g, shell, -4, -9, 3); oval(g, wash(ink.teal, 1, 0.8), -4, -9, 1.6); }
      if (which === 2) line(g, wash(ink.amber, 1, 0.9), 1.8, "M-11 -7.8H11");
      for (const x of [-8, 8]) oval(g, steelDark, x, 0.2, 1.3);
    },
    hat: (g) => {
      plate(g, wash(ink.violet, 0.5, 0.56), "M-8.6 0V-9.4H8.6V0Q0 1.6 -8.6 0Z");
      plate(g, wash(ink.violet, 0.74, 0.7), "M-9.6 -9V-12Q0 -14.6 9.6 -12V-9Q0 -7.4 -9.6 -9Z");
      line(g, shell, 1, "M-3 -13.4Q0 -20.6 3 -13.4");
    },
    bass: (g) => {
      plate(g, wash(ink.hull, 0.8, 0.56), "M-8 0C-13.4 -2 -12.6 -12 -7.4 -14.4C-10.8 -17.6 -8.6 -24 -3 -25L-2.4 -36.6Q0 -39 2.4 -36.6L3 -25C8.6 -24 10.8 -17.6 7.4 -14.4C12.6 -12 13.4 -2 8 0Z");
      line(g, tone(light ? 0.4 : 0.7, ink.hull), 0.8, "M-6 -2.4C-9.4 -4 -9 -10.6 -5 -13");
      line(g, steel, 1.3, "M10.4 -4.8h1.8M9.2 -12.6h1.8");
    },
    satchel: (g) => {
      line(g, brown, 1.4, "M-7 -11C-6 -20 6 -20 7 -11");
      plate(g, brown, "M-10 -1V-11H10V-1Q10 0 9 0H-9Q-10 0 -10 -1Z");
      plate(g, pick("#c0906f", "#a57e69"), "M-10 -11.4H10V-6.4Q0 -3.4 -10 -6.4Z");
      fill(g, wash(ink.amber, 1, 0.9), "M-2 -6.6H2V-2.8H-2Z");
    },
  };
  const [slats, belt] = [30, 6.4];
  /** Half of the ring, a belt of dark slats: the far one is behind the planet, and the near one before it. */
  const halfRing = (g: Pen, isNear: boolean, turned: number) => {
    const half = (rx: number, ry: number) => {
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, isNear ? 0 : Math.PI, isNear ? Math.PI : TAU);
      g.stroke();
    };
    g.lineCap = "butt";
    for (const [colour, wide] of [[rim, belt * 2 + 1.6], [steel, belt * 2]] as const) {
      [g.strokeStyle, g.lineWidth] = [colour, wide];
      // As a ring that lies flat is seen: wide at its two ends, and narrow before and behind.
      g.save();
      g.scale(1, RING.ry / RING.rx);
      half(RING.rx, RING.rx);
      g.restore();
    }
    for (let i = 0; i < slats; i++) {
      const a = (i / slats) * TAU - turned;
      if (Math.sin(a) > 0 !== isNear) continue;
      const [c, s] = [Math.cos(a), (Math.sin(a) * RING.ry) / RING.rx];
      line(g, rim, 0.5, `M${c * (RING.rx - belt)} ${s * (RING.rx - belt)}L${c * (RING.rx + belt)} ${s * (RING.rx + belt)}`);
    }
  };
  const planet = (g: Pen) => at(g, 0, 0, 0, 1, () => {
    const { R } = PLANET;
    oval(g, wash(ink.amber, 0.5, 0.7), 0, 0, R);
    g.save();
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.clip();
    fill(g, wash(ink.amber, 0.7, 0.84), "M-26 -14Q0 -8 26 -15V-9Q0 -3 -26 -8ZM-26 6Q0 13 26 5V9Q0 17 -26 10Z");
    for (const [x, y, r] of [[-10, -1, 4], [9, 16, 3], [6, -17, 2.6], [13, -2, 2.2]] as const) oval(g, wash(ink.amber, 0.82, 0.54), x, y, r, r * 0.8);
    g.fillStyle = light ? "rgba(70,60,110,.1)" : "rgba(6,8,22,.26)";
    g.beginPath();
    g.rect(-40, -40, 80, 80);
    g.arc(-7, -5, R * 1.08, 0, TAU);
    g.fill("evenodd");
    g.restore();
    line(g, rim, 0.8, `M${-R} 0A${R} ${R} 0 1 0 ${R} 0A${R} ${R} 0 1 0 ${-R} 0`);
    brightEdge(g, 0, 0, R, -2.6, -0.9);
  });

  /** One of the ships that stand there: a long belly, and behind it a fin. */
  const ship = (g: Pen, colour: string, x: number, y: number, size: number) => at(g, x, y, 0, size, () => fill(g, colour, "M-6 -3Q-4 -15 24 -16H54L68 -46H80L77 -13Q72 -3 54 -2V0H50V-2H18V0H14V-2H0Q-6 -2 -6 -3Z"));
  /** He has come from far away, 45 high without his eyes. Those are on two long stalks, and each looks where it likes: `aims` says where from its head. */
  const traveller = (g: Pen, aims: readonly [Place, Place], bends: number, open: number, sighs: number, breath: number) => {
    for (const x of [-5, 5]) {
      line(g, skinDark, 5, `M${x} -10V-3`);
      fill(g, wash(ink.violet, 1, 0.5), `M${x - 6.4} 0.6Q${x - 6.4} -4.4 ${x - 1} -4.4H${x + 3}V.6Z`);
    }
    at(g, 0, -8, -0.16 * bends, 1, () => {
      fill(g, coat, `M-11 2C${-13 - breath * 0.4} -10 -11 -22 -6 -25H6C11 -22 ${13 + breath * 0.4} -10 11 2Q0 5 -11 2Z`);
      line(g, coatDark, 1, "M-1 -23V3.4M4.4 -8.6h4.4");
      for (const y of [-15, -7]) oval(g, coatDark, -4, y, 1);
      at(g, -1 - 1.4 * bends, -26 + 1.6 * sighs, -0.06 * bends, 1, () => {
        aims.forEach(([x, y], i) => {
          const foot = i ? 3.4 : -3.4;
          line(g, skinDark, 2.6, `M${foot} -9C${foot * 1.6} -18 ${x - (x - foot) * 0.24} ${y + 13} ${x} ${y}`);
        });
        fill(g, skin, "M-10.4 -4C-11 -13 -6 -15.4 0 -15.4C6 -15.4 11 -13 10.4 -4C10 2 5 3.4 0 3.4C-5 3.4 -10 2 -10.4 -4Z");
        line(g, skinDark, 1.1, `M-7.4 ${-3.6 + 0.4 * sighs}Q-4 ${-2.4 - 2.8 * sighs} 0.6 ${-3.6 + 0.4 * sighs}`);
        oval(g, pick("rgba(228,96,100,.3)", "rgba(226,110,110,.3)"), 5, -4.4, 2.4, 1.6);
        aims.forEach(([x, y], i) => {
          const [lookX, lookY] = [i ? -0.5 : -0.7, 0.5 + 0.2 * bends];
          oval(g, skin, x, y, 5.8);
          g.save();
          g.beginPath();
          g.ellipse(x, y, 4.7, 4.7 * Math.max(0.1, open), 0, 0, TAU);
          g.fillStyle = pick("#ffffff", "#eceff6");
          g.fill();
          g.clip();
          oval(g, dark, x + 2 * lookX, y + 2 * lookY, 2.3);
          oval(g, "#ffffff", x + 2 * lookX + 0.6, y + 2 * lookY - 0.8, 0.7);
          g.restore();
        });
      });
      fill(g, scarf, "M-7.6 -25.6Q0 -20.4 7.6 -25.6V-21.4Q0 -17 -7.6 -21.4Z");
      line(g, scarf, 4, "M6 -21.6Q10.6 -17 9.4 -10");
    });
  };
  /** The trolley he has fetched already, and on it only his lamp. */
  const trolley = (g: Pen) => {
    line(g, rim, 2.6, "M-15 -25L-9 -5H17");
    line(g, steel, 1.4, "M-15 -25L-9 -5H17");
    for (const x of [-6, 14]) { oval(g, steelDark, x, -1.8, 2.6); oval(g, shell, x, -1.8, 0.9); }
    line(g, wash(ink.coral, 1, 0.8), 2.8, "M-18.4 -25.4L-12.6 -25");
    line(g, steelDark, 1.1, "M4 -16C3 -24 13 -24 12 -16");
    plate(g, wash(ink.teal, 0.9, 0.6), "M3 -5.6V-8.2H13V-5.6ZM4 -15.4L5.6 -18.2H10.4L12 -15.4Z", 0.6);
    plate(g, glass("#f4f1e4", "#ffe0a0"), "M4.4 -8.2V-15.4H11.6V-8.2Z", 0.6);
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // Those who have landed stand one behind the other, and one sees their fins.
          fill(g, pale, "M-330 0V-9H-60V-13H-26V-8H150V-13H196V-8H230V0Z");
          for (const [x, size, isNear] of FINS) ship(g, isNear ? near : pale, x, 0, size);
        });
        dust(g, [[-92, 7], [96, 5], [-30, 4]]);
        // It hangs there a little over the ground.
        haze(g, PLANET.x, -1, 40, 2.4, 0, light ? "rgb(110,100,130)" : "rgb(4,6,14)", light ? 0.3 : 0.6);
        shine(g, TRAVELLER + 42, -14, 46);
        at(g, TRAVELLER + 33, 0, 0, 1.1, () => trolley(g));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // One goes, very slowly, from behind the others until it is lost.
          const up = t / 60;
          g.globalAlpha = 1 - smooth((up - 0.62) / 0.3);
          ship(g, near, -140, 26 - 98 * up, 0.72);
          g.globalAlpha = 1;
          ship(g, near, -178, 0, 1.36);
        });
        const turned = (t / 60) * TAU;
        const all = BAGS.map((bag, i) => ({ bag, i, a: LOOKS_AT + (i / BAGS.length) * TAU - turned })).sort((a, b) => Math.sin(a.a) - Math.sin(b.a));
        at(g, PLANET.x, PLANET.y + 0.9 * often(6), LEANS, 1, () => {
          const put = (isNear: boolean) => all.filter(({ a }) => Math.sin(a) > 0 === isNear).forEach(({ bag, i, a }) => at(g, RING.rx * Math.cos(a), RING.ry * Math.sin(a) + 0.6, -LEANS, 0.94 + 0.12 * Math.sin(a), () => bags[bag](g, i / 2)));
          halfRing(g, false, turned);
          put(false);
          at(g, 0, 0, -LEANS, 1, () => planet(g));
          halfRing(g, true, turned);
          put(true);
        });
        // How far the next one is from where he looks, and whether it is a red one.
        const since = ((t + NEXT / 2) % NEXT) - NEXT / 2;
        const isRed = Math.round(t / NEXT) % 2 === 0;
        const near1 = 1 - smooth((Math.abs(since) - 0.7) / 1.4);
        const hopes = near1 * (isRed ? 1 : 0.45);
        const no = isRed ? smooth((since - 0.9) / 0.5) * (1 - smooth((since - 2.4) / 0.7)) : 0;
        const bends = Math.max(0, hopes - 0.6 * no);
        const both: Place = [-25, -13 + 0.8 * often(20)];
        const aims = [mix([-22 + 2 * often(5), -24 + 1.6 * often(7)], [both[0] - 5, both[1]], hopes), mix([13 + 2 * often(4, 2), -27 + 1.4 * often(9)], [both[0] + 7, both[1] - 4], hopes)] as const;
        at(g, TRAVELLER, 0, 0, 1.14, () => {
          const [shoulder, hand]: readonly Place[] = [[8, -28], [12.6, -25.4]];
          traveller(g, aims, bends, blinks(t, 5.2), no, often(15));
          const bent = elbow(shoulder, hand, 7.6, [0, 1]);
          line(g, coatDark, 5.4, `M${shoulder}L${bent}L${hand}`);
          oval(g, skin, ...hand, 2.8);
          // The other hand is ready for it, every time.
          const grabs = mix([-10, -14], [-17, -23], bends);
          const from: Place = [-7 - 3 * bends, -27];
          line(g, coatDark, 5.4, `M${from}L${elbow(from, grabs, 8, [0.2, 1])}L${grabs}`);
          oval(g, skin, ...grabs, 2.8);
        });
      },
    },
  };
};
