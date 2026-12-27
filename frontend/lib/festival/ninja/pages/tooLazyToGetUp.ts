import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { outOfSight } from "./outOfSight";

/** The way of the star: from the hand to the kettle, to the gong, to the beam, and down to the flap of the lantern. */
const WAY: readonly Place[] = [[150, -28], [74, -25], [-26, -50], [30, -86], [92, -61]];
/** The lantern, and the round window. */
const [LANTERN, WINDOW] = [{ x: 109, y: -78 }, { x: -92, y: -56, r: 27 }];
/** Where he lies, with his eyes at the edge of the bedding. */
const BED = { x: 194, y: -20 };
/** Three times a minute: the star is there when a page opens, and the flap is shut. Nine seconds later he is thirsty, and the second one opens it. */
const [ROUND, SHUTS, OPENS, THROWS] = [20, 0, 10.6, 0.8];
/** What he does in between: his eyes shut, he drinks, and he takes the next star. */
const [SLEEPS, DRINKS, TAKES] = [[3.2, 8.6], [12.6, 15.4], 16.6] as const;

/** Graph: it is warm in bed, and the lantern still burns. One star is enough: kettle, gong, beam, clap. */
export const tooLazyToGetUp: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, wash, wood, woodDark, stone, cloths, red, white, paper, paperDark, plate, boards, shade, glass, eyes, star, dusk, near, behind, skins, shed, TAU } = kit;
  const [quilt, quiltDark, quiltLight] = [cloths.indigo.cloth, cloths.indigo.shade, pick("#8b99c4", "#8592c4")];
  const him = skins.warm;
  const lengths = WAY.slice(1).map(([x, y], i) => Math.hypot(x - WAY[i][0], y - WAY[i][1]));
  const whole = lengths.reduce((a, b) => a + b);
  /** Where the star is after `u` of its way, and how many of its corners it has behind it. */
  const along = (u: number): { place: Place; corners: number } => {
    let left = Math.max(0, Math.min(1, u)) * whole;
    for (const [i, long] of lengths.entries()) {
      if (left <= long) return { place: mix(WAY[i], WAY[i + 1], left / long), corners: i };
      left -= long;
    }
    return { place: WAY[WAY.length - 1], corners: lengths.length };
  };
  /** When it is at each corner, as a share of its way. */
  const corner = lengths.map((_, i) => lengths.slice(0, i + 1).reduce((a, b) => a + b) / whole);

  /** The kettle on its small stove, 30 high. */
  const kettle = (g: Pen) => {
    plate(g, stone, "M-13 0V-9H13V0Z", 0.8);
    fill(g, tone(light ? 0.86 : 0.24, ink.line), "M-5 -2V-7H5V-2Z");
    fill(g, wash(ink.cloth, 0.86, 0.7), "M-12 -11C-15 -20 -9 -25 0 -25C9 -25 15 -20 12 -11Q0 -7.6 -12 -11Z");
    line(g, wash(ink.cloth, 0.86, 0.7), 4, "M-11 -16Q-16 -17 -18 -22");
    line(g, woodDark, 2, "M-8 -23Q0 -40 8 -23");
    line(g, wash(ink.cloth, 0.5, 0.96), 1.1, "M-8.6 -18Q-6 -22 -1 -22.6");
  };
  const gongStand = (g: Pen) => {
    line(g, woodDark, 3.4, "M-17 0V-46M17 0V-46");
    line(g, woodDark, 3.8, "M-23 -46H23");
    line(g, woodDark, 2.6, "M-23 -1H-11M11 -1H23");
  };
  const gong = (g: Pen, sways: number) => at(g, 0, -45, sways, 1, () => {
    line(g, red, 1, "M-7 0V9M7 0V9");
    oval(g, wash(ink.gold, 1, 0.78), 0, 18, 12.6);
    oval(g, wash(ink.wood, 0.6, 0.6), 0, 18, 9.6);
    oval(g, wash(ink.gold, 1, 0.78), 0, 18, 8.4);
    oval(g, wash(ink.wood, 0.6, 0.6), 0, 18, 3);
  });
  /** The lantern, 40 high, hanging from its beam. `shut` is how far the flap is down before its paper. */
  const lantern = (g: Pen, shut: number) => {
    line(g, woodDark, 1.6, "M0 -12V0");
    fill(g, glass(paper, "#ffdf9e"), "M-14 2H14V38H-14Z");
    line(g, woodDark, 1.1, "M-14 14H14M-14 26H14M-4.6 2V38M4.6 2V38");
    // Seen a little from the side: open, it stands out like the roof of a stall.
    const [x, y]: Place = [-14 - 13 * Math.sin((1 - shut) * 1.35), 5 + 34 * Math.sin(shut * 1.35 + 0.2) - 6.6];
    const low = Math.min(39, y + 6);
    const flap = `M-15 1H15L${15 - 9 * (1 - shut)} ${low - 4 * (1 - shut)}L${x} ${low}Z`;
    plate(g, paperDark, flap, 0.9);
    // Its inner side is of paper, and the outer one of wood.
    const isOutside = smooth((shut - 0.3) / 0.4);
    if (isOutside > 0) {
      g.save();
      g.globalAlpha *= isOutside;
      plate(g, wood, flap, 0.9);
      g.restore();
    }
    if (shut > 0.4) line(g, woodDark, 0.9, `M${-9 - 8 * (1 - shut)} ${low - 5}L-9 6M9 6V${low - 6}`);
    plate(g, woodDark, "M-17 -2H17V2.4H-17Z", 0.7);
    plate(g, woodDark, "M-16 37.6H16V41H-16Z", 0.7);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          const { x, y, r } = WINDOW;
          const pane = `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
          fill(g, light ? tone(0.12, ink.sky) : tone(0.12, [96, 116, 196]), pane);
          dusk(g, pane, [y - r, y + r]);
          g.save();
          g.clip(new Path2D(pane));
          fill(g, near, `M${x - 34} ${y + 30}Q${x - 14} ${y + 12} ${x - 3} ${y - 6}Q${x + 2} ${y - 9} ${x + 7} ${y - 5}Q${x + 18} ${y + 14} ${x + 38} ${y + 30}Z`);
          fill(g, light ? "#ffffff" : tone(0.36, [210, 220, 250]), `M${x - 8.6} ${y + 3}Q${x - 4} ${y - 5} ${x - 3} ${y - 6}Q${x + 2} ${y - 9} ${x + 7} ${y - 5}L${x + 12} ${y + 4}L${x + 7} ${y + 1}L${x + 3} ${y + 5}L${x - 2} ${y + 1}Z`);
          g.restore();
          line(g, near, 5, pane);
        });
        boards(g);
        // The beam goes through the whole room.
        plate(g, wood, "M-60 -96H230V-88H-60Z", 0.8);
        line(g, woodDark, 0.7, "M-40 -92.6H60M90 -91.4H210");
        shade(g, WAY[1][0] - 4, -2.6, 20);
        shade(g, WAY[2][0] - 12, -2.6, 26);
        at(g, WAY[1][0] - 12, -2.6, 0, 1, () => kettle(g));
        at(g, WAY[2][0] - 14, -2.6, 0, 1, () => gongStand(g));
        // A basket for those that have done their work, and one of them did not quite get there.
        plate(g, wash(ink.gold, 0.66, 0.5), "M93 -2.6L90 -14H116L113 -2.6Z", 0.8);
        line(g, wash(ink.wood, 0.7, 0.4), 0.8, "M91 -10.6H115M92 -6.6H114M98 -14l1 11M107 -14l-1 11");
        star(g, 126, -4.6, 5, 0.3);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // By night the moon goes behind a branch there, and by day a bird sits on it.
          const { x, y, r } = WINDOW;
          g.save();
          g.beginPath();
          g.arc(x, y, r - 2.4, 0, TAU);
          g.clip();
          if (!light) oval(g, tone(0.5, [226, 230, 250]), x - 16 + (32 * (0.5 - 0.5 * Math.cos((t / 60) * TAU))), y - 15, 4.6);
          const sways = 0.8 * often(6);
          line(g, tone(light ? 0.34 : 0.3, ink.line), 2, `M${x + 28} ${y - 22}Q${x + 12} ${y - 19} ${x - 4} ${y - 13 + sways}M${x + 14} ${y - 19}Q${x + 8} ${y - 12} ${x + 6} ${y - 9 + sways}`);
          for (const [dx, dy] of [[-4, -14], [2, -17], [10, -21], [6, -9], [18, -17]] as const) oval(g, tone(light ? 0.3 : 0.26, ink.pine), x + dx, y + dy + sways, 5, 2);
          g.restore();
        });

        /** Two throws in each round: how many seconds ago the star was at the flap, or less than 0 where it is still on its way. */
        const shutSince = s > 15 ? s - ROUND - SHUTS : s - SHUTS;
        const openSince = s - OPENS;
        const shut = smooth((shutSince - 0.05) / 0.3) * (1 - smooth((openSince - 0.05) / 0.4));
        const claps = Math.exp(-5 * Math.max(0, shutSince - 0.3)) * Math.sin(Math.max(0, shutSince - 0.3) * 26) * (shutSince > 0.3 && shutSince < 3 ? 1 : 0);
        const flights = [shutSince, openSince].map((since) => ({ since, u: 1 + since / THROWS }));

        const hit = (i: number) => Math.max(...flights.map(({ since }) => { const ago = since + THROWS * (1 - corner[i]); return ago > 0 && ago < 6 ? Math.exp(-1.1 * ago) * Math.sin(ago * 7) : 0; }));
        at(g, WAY[2][0] - 14, -2.6, 0, 1, () => gong(g, 0.2 * hit(1)));
        for (const i of [0, 1]) {
          const u = (t / 6 + i * 0.5) % 1;
          g.save();
          g.globalAlpha = 0.8 * Math.sin(Math.PI * u);
          line(g, light ? near : tone(0.34, ink.line), 2, `M${43.5 - 5 * u} ${-27 - 12 * u}q3 -3 0 -6t0 -6`);
          g.restore();
        }
        at(g, LANTERN.x, LANTERN.y, 0.05 * claps + 0.012 * often(7), 1, () => lantern(g, Math.max(0, Math.min(1, shut + 0.06 * claps))));
        if (!light) shed(g, LANTERN.x - 6, LANTERN.y + 22, 60, 0.46 * (1 - shut));

        // Thin dashes say how it went, and where it hit something there is a small star of strokes.
        for (const { since, u } of flights) {
          if (u < 0 || since > 5.4) continue;
          const fades = 1 - smooth((since - 3) / 2.2);
          const { place, corners } = along(u);
          g.save();
          g.globalAlpha = fades;
          g.setLineDash([4.4, 4]);
          line(g, wash(ink.red, 1, 0.96), 1.5, `M${WAY.slice(0, corners + 1).join("L")}L${place}`);
          g.setLineDash([]);
          for (const [i, [x, y]] of WAY.slice(1).entries()) {
            const ago = since + THROWS * (1 - corner[i]);
            if (ago < 0) continue;
            const [from, to] = [3 + 2 * smooth(ago / 0.2), 5 + 4.4 * smooth(ago / 0.2)];
            line(g, wash(ink.red, 1, 0.96), 1.4, [0.2, 1.1, 2.1, 3.3, 4.4, 5.4].map((a) => `M${x + from * Math.cos(a)} ${y + from * Math.sin(a)}L${x + to * Math.cos(a)} ${y + to * Math.sin(a)}`).join(""));
          }
          g.restore();
          if (u < 1) star(g, ...place, 6.4, u * 34);
          else if (since < 1) {
            // It falls into the basket.
            const k = since / 0.62;
            if (k < 1) star(g, 92 + 11 * k, -61 - 14 * k + 62 * k * k, 6.4, 34 + 9 * k);
          }
        }

        // He himself: two eyes and one arm.
        const asleep = smooth((s - SLEEPS[0]) / 0.7) * (1 - smooth((s - SLEEPS[1]) / 0.35));
        const breath = often(12);
        const drinks = smooth((s - DRINKS[0]) / 0.7) * (1 - smooth((s - DRINKS[1]) / 0.6));
        fill(g, wash(ink.gold, 0.4, 0.4), "M150 -2.6C149 -8 154 -9 160 -9H232V-2.6Z");
        // His pillow, and the dark in the bedding.
        plate(g, white, "M164 -8C160 -14 164 -20 172 -20H200V-8Z", 0.6);
        fill(g, quiltDark, `M172 -9C166 -26 176 ${-41 - breath} 196 ${-42 - breath}H232V-9Z`);
        // They go with the star, and to the cup.
        const flying = along(flights[s > 5 && s < 15 ? 1 : 0].u).place;
        const [x, y] = s > 15 && s < 17 ? mix(WAY[WAY.length - 1], flying, smooth((s - 15.4) / 0.7)) : flying;
        const looks = mix([Math.max(-1, (x - BED.x) / 80), Math.max(-1, (y + 26) / 34)], [-0.5, 0.7], drinks);
        at(g, BED.x - 6, BED.y - 4 - 0.4 * breath, -0.06, 1, () => {
          fill(g, him.skin, "M-13.6 5C-16 -7 -8 -13 1 -13C11 -13 15 -6 13 6Z");
          fill(g, pick("#4a3a40", "#62525c"), "M-14 -4C-14 -18 13 -20 14 -3Q8 -11 0 -10.4Q-8 -10.6 -14 -4Z");
          at(g, -2, -3, 0, 1.12, () => eyes(g, { gaze: looks, open: 1 - 0.95 * asleep, wide: 0.3 }, 4.6));
        });
        // The quilt, up to his nose.
        fill(g, quilt, `M170 -2.6C164 -12 168 -19 178 -19.4C192 -20 198 ${-34 - breath} 212 ${-40 - breath}Q222 ${-42 - breath} 232 ${-41 - breath}V-2.6Z`);
        line(g, quiltLight, 2.4, `M172 -15.6C186 -19 196 ${-31 - breath} 211 ${-37 - breath}`);
        for (const [x, y] of [[190, -11], [204, -21], [206, -8], [219, -31], [221, -17]] as const) line(g, quiltLight, 1.1, `M${x - 3} ${y}h6M${x} ${y - 3}v6`);

        const shoulder: Place = [180, -15];
        const [rests, aims, back, throwsAt]: readonly Place[] = [[149, -8], [152, -30], [166, -36], [150, -28]];
        /** Before each throw he goes back a little, and afterwards the hand stays where it let go for a moment. */
        const armOf = (when: number, holds: number) => {
          const since = when + THROWS;
          const takes = smooth((since + holds) / 0.8);
          const draws = smooth((since + 0.7) / 0.5) * (1 - smooth((since + 0.12) / 0.12));
          const thrown = smooth((since + 0.12) / 0.14);
          const falls = smooth((since - 1.7) / 1);
          return { takes: takes * (1 - falls), draws, thrown, has: since < 0 ? smooth(takes * 2) : 0 };
        };
        const first = armOf(s > 12 ? s - ROUND - SHUTS : s - SHUTS, ROUND - TAKES);
        const second = armOf(s > 15 ? -9 : s - OPENS, 1.6);
        const now = s > 6 && s < 14 ? second : first;
        let hand: Place = mix(rests, mix(mix(aims, back, now.draws), throwsAt, now.thrown), now.takes);
        const mouth: Place = [177, -25];
        const table: Place = [148, -11];
        const reaches = momentOf(s, [12.1, 15.6], 0.4, 0.35);
        hand = mix(mix(hand, table, reaches), mouth, drinks * (1 - reaches));
        const isHeld = s > 12.46 && s < 15.96;
        const [holdX, holdY] = isHeld ? hand : table;
        const cup = () => at(g, holdX - 1, holdY - 1, 0.55 * drinks * (1 - reaches), 1, () => {
          plate(g, white, "M-4.4 -5.4H4.4L3.4 4H-3.4Z", 0.7);
          line(g, wash(ink.cloth, 0.8, 0.8), 1.1, "M-4 -2.6H4");
        });
        plate(g, wood, "M139 -8.6H155V-6H139ZM141 -6h2.6v3.6h-2.6ZM150.4 -6h2.6v3.6h-2.6Z", 0.6);
        if (!isHeld) cup();
        const bent = elbow(shoulder, hand, 16.6, [-0.1, 1]);
        const rested: Place = [bent[0], Math.min(-5.6, bent[1])];
        for (const [colour, wide] of [[cloths.rust.shade, 9.8], [cloths.rust.cloth, 8.4]] as const) line(g, colour, wide, `M${shoulder}L${rested}L${mix(hand, rested, 0.3)}`);
        line(g, him.skin, 5.4, `M${mix(hand, rested, 0.24)}L${mix(hand, rested, 0.1)}`);
        if (now.has > 0) star(g, hand[0] - 4 * now.has, hand[1] - 5 * now.has, 6.4 * now.has, 0.3 + now.draws);
        oval(g, him.skin, ...hand, 4.2, 3.7);
        for (const [dx, dy] of [[-3.4, -2.4], [-4.4, -0.2], [-3.8, 1.8]]) line(g, him.skin, 2.1, `M${hand}l${dx} ${dy}`);
        if (isHeld) cup();
        // The edge of the quilt lies over his shoulder.
        fill(g, quilt, "M176 -2.6C172 -10 174 -19 182 -20L194 -14V-2.6Z");
      },
    },
  };
};
