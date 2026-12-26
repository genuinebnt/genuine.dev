import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

/** The opening to the garden: the wall is pushed aside there. */
const OPEN = "M-250 -86H22V-4H-250Z";
/** Where the fan stands, how high its middle is, and how far from it he kneels. */
const [FAN, MIDDLE, NEAR] = [152, -55, 53];

/** TIL: one can talk into the fan, and it makes a robot of one. He has been doing it for an hour. */
export const aaaah: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, inside, arm, leg, ground, white, paper, skins, pick, dusk, pale, near, hint, behind } = kit;
  const { side } = neighbours(kit);
  const skin = skins.fair;
  const [wood, woodDark] = [wash(ink.wood, 0.72, 0.6), wash(ink.wood, 0.94, 0.8)];
  const [mint, mintDark] = [wash([130, 196, 190], 0.9, 0.72), wash([88, 156, 156], 0.92, 0.74)];

  /** The head of the fan, whose middle is at 0, 0. `yaw` is how far it has turned from the left towards us. */
  const fanHead = (g: Pen, yaw: number, turn: number) => {
    const [face, along] = [Math.sin(yaw), Math.cos(yaw)];
    // Motor, back of the cage, blades, front of the cage.
    at(g, 7 * along, 0, 0, 1, () => { inked(g, white, `M${-8 * along - 4 * face} -5.6H${7 * along + 1}Q${11 * along + 3} -5 ${11 * along + 3} 0Q${11 * along + 3} 5 ${7 * along + 1} 5.6H${-8 * along - 4 * face}Z`, 0.9); round(g, mintDark, 6 * along + 1, -7, 1.6, 1.8, 0, 0.7); });
    const [rx, ry] = [4.4 + 17.6 * face, 22];
    round(g, light ? "rgba(255,255,255,.72)" : "rgba(170,180,220,.16)", 2.6 * along, 0, rx, ry, 0, 0.9);
    for (let i = 0; i < 4; i++) {
      const a = turn + (i / 4) * TAU;
      // A blade of a fan that runs is no more than a shadow.
      g.globalAlpha = 0.5;
      fill(g, mintDark, `M0 0Q${Math.cos(a - 0.5) * 12 * (rx / ry)} ${Math.sin(a - 0.5) * 12} ${Math.cos(a) * 19 * (rx / ry)} ${Math.sin(a) * 19}Q${Math.cos(a + 0.7) * 17 * (rx / ry)} ${Math.sin(a + 0.7) * 17} 0 0Z`);
      g.globalAlpha = 1;
    }
    line(g, soft, 0.7, Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return `M${-2.4 * along} 0Q${-3.4 * along + Math.cos(a) * rx * 0.6} ${Math.sin(a) * ry * 0.6} ${Math.cos(a) * rx} ${Math.sin(a) * ry}`; }).join(""));
    g.strokeStyle = rim; g.lineWidth = 1.2; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.stroke();
    g.strokeStyle = soft; g.lineWidth = 0.7; g.beginPath(); g.ellipse(-1.6 * along, 0, rx * 0.62, ry * 0.62, 0, 0, TAU); g.stroke();
    round(g, mint, -3 * along, 0, 1.8 + 3 * face, 4.6, 0, 0.9);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The garden: a wall with a hose on its hook, and beans that have climbed up their poles.
          dusk(g, OPEN, [-86, -20]);
          fill(g, pale, "M-250 -42H22V-4H-250Z");
          fill(g, near, "M-254 -42L-250 -48H22V-42ZM-250 -12Q-140 -16 22 -11V-4H-250Z");
          for (const r of [13, 9.6, 6.4]) { g.strokeStyle = hint(ink.leaf, light ? 0.5 : 0.46); g.lineWidth = 2.2; g.beginPath(); g.ellipse(-104, -30, r, r * 0.86, 0, 0, TAU); g.stroke(); }
          line(g, near, 2, "M-108 -44H-100V-40");
          line(g, hint(ink.leaf, light ? 0.5 : 0.46), 2.2, "M-92 -26Q-84 -20 -86 -14");
          for (const x of [-206, -184, -162]) line(g, near, 1.7, `M${x - 11} -8L${x + 5} -80M${x + 11} -8L${x - 5} -80`);
          line(g, near, 1.7, "M-212 -72H-156");
          for (let i = 0; i < 24; i++) { const [x, y] = [-216 + ((i * 29) % 66), -18 - ((i * 17) % 58)]; oval(g, hint(ink.leaf, light ? 0.36 : 0.36), x, y, 4.6, 3.4, i); if (i % 4 === 0) line(g, hint(ink.leaf, 0.6), 1.8, `M${x + 3} ${y + 2}q2 5 .6 10`); }
          for (const [x, y] of [[-34, -16], [-20, -22], [-6, -15], [8, -20]] as const) for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]] as const) oval(g, near, x + dx, y + dy, 6, 5);
        });
        // The wall of the room, the posts, and the beam over the opening.
        const wall = g.createLinearGradient(22, 0, 230, 0);
        for (const [share, much] of [[0, 1], [0.7, 0.8], [1, 0.5]] as const) wall.addColorStop(share, light ? `rgba(246,236,214,${0.7 * much})` : `rgba(92,84,104,${0.34 * much})`);
        fill(g, wall, "M22 -98H232V0H22Z");
        const beam = g.createLinearGradient(-250, 0, 40, 0);
        for (const [share, much] of [[0, 0], [0.4, 0.8], [1, 1]] as const) beam.addColorStop(share, light ? `rgba(178,140,110,${much * 0.9})` : `rgba(116,96,100,${much * 0.8})`);
        fill(g, beam, "M-250 -92H24V-86H-250Z");
        inked(g, wood, "M20 -100H27V0H20Z", 0.9);
        // The sill, the mats, and their seam.
        fill(g, beam, "M-250 -5H24V-1H-250Z");
        ground(g, "mats", 2.8);
        line(g, wash([92, 120, 92], 0.8, 0.7), 1.3, "M27 -2.6H70M76 -2.6H176M182 -2.6H232");
        // A paper with a rabbit he has drawn, stuck to the wall, and tea with ice on a tray.
        at(g, 205, -26, 0.05, 1, () => { inked(g, paper, "M-11 -13H11V13H-11Z", 0.7); line(g, wash(ink.red), 1.3, "M-5 3Q-5 -2 0 -2Q5 -2 5 3Q4 8 0 8Q-4 8 -5 3ZM-2.6 -1.4Q-6 -9 -3 -9.6Q-1 -9 -1 -2M2.6 -1.4Q6 -9 3 -9.6Q1 -9 1 -2M-1.6 2.4V3M1.8 2.4V3M-1 5.2H1"); });
        inked(g, woodDark, "M34 -3.4H60V-1H34Z", 0.8);
        inked(g, light ? "rgba(255,255,255,.8)" : "rgba(190,200,230,.3)", "M42 -20H53L51.6 -3.6H43.4Z", 0.8);
        fill(g, wash([176, 116, 62], 0.86, 0.8), "M42.8 -14.6H52.4L51.4 -4.2H43.8Z");
        for (const [x, y, a] of [[45.4, -14, 0.3], [49.6, -13, -0.2]] as const) at(g, x, y, a, 1, () => inked(g, light ? "rgba(255,255,255,.8)" : "rgba(220,230,250,.5)", "M-2 -2H2V2H-2Z", 0.5));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // One drop at a time.
          const drop = ((t / 60) * 12) % 1;
          oval(g, hint(ink.sea, light ? 0.7 : 0.7), -86, -13 + (drop < 0.6 ? 0 : 12 * ((drop - 0.6) / 0.4) ** 2), 1.2 * smooth(drop / 0.5), 1.7 * smooth(drop / 0.5));
        });

        /** How far something has come that goes to and fro so many times in a round. Its end goes on where it began. */
        const swings = (times: number) => (s / 20) * TAU * times;
        // The fan looks away to our side and back again, three times a minute, and he stays in front of it.
        const yaw = 0.08 + 0.86 * smooth((s - 3) / 4.4) * (1 - smooth((s - 9) / 4.4));
        const late = 0.08 + 0.86 * smooth((s - 3.4) / 4.4) * (1 - smooth((s - 9.3) / 4.4));
        const breath = momentOf(s, [14.6], 1.8, 0.45);
        const x = FAN - NEAR * Math.cos(late) - 6 * breath;
        const moving = Math.min(1, 4 * smooth((s - 3.4) / 0.6) * (1 - smooth((s - 7.4) / 0.6)) + 4 * smooth((s - 9.3) / 0.6) * (1 - smooth((s - 13.3) / 0.6)));
        const steps = Math.sin(s * 7) * moving;

        // The stand; the ribbon says where the wind goes.
        inked(g, mint, `M${FAN - 15} 0Q${FAN - 14} -4.6 ${FAN - 4} -5H${FAN + 4}Q${FAN + 14} -4.6 ${FAN + 15} 0Z`, 0.9);
        pipe(g, white, 4, `M${FAN} -5V-30`, 1.8);
        pipe(g, mintDark, 2.4, `M${FAN} -30V${MIDDLE + 6}`, 1.6);
        round(g, wash(ink.red), FAN - 6, -2.6, 1.6, 1, 0, 0.6); round(g, white, FAN, -2.6, 1.6, 1, 0, 0.6); round(g, white, FAN + 6, -2.6, 1.6, 1, 0, 0.6);
        line(g, rim, 1.4, `M${FAN + 14} -1Q${FAN + 40} -3.4 ${FAN + 84} -1.4`);
        at(g, FAN, MIDDLE, 0, 1, () => fanHead(g, yaw, t * TAU * 2.3));

        // He: knees on the mat, one hand on them, the other one at his mouth.
        const lean = 0.2 - 0.26 * breath + 0.02 * often(20);
        const sound = s < 15 ? 1 - breath : smooth((s - 16.9) / 0.4);
        at(g, x - 14, 0, 0, 1, () => {
          const hip = [-6 + steps, -20] as const;
          for (const back of [1, -1]) {
            const kneel = [4 + back * 3 * steps, -4] as const;
            pipe(g, skin.skin, 5.2, `M${kneel}L${kneel[0] - 19} -3`);
            inked(g, skin.skin, `M${kneel[0] - 17} -5.4Q${kneel[0] - 25} -6.6 ${kneel[0] - 26} -1.4Q${kneel[0] - 23} .4 ${kneel[0] - 17} -.6Z`, 0.8);
            leg(g, { from: [hip[0] + 1, hip[1]], to: [(hip[0] + kneel[0]) / 2 + 2, -12], half: 6, bends: [1, 0] }, wash([92, 128, 176]), 8.4);
            pipe(g, skin.skin, 5.6, `M${(hip[0] + kneel[0]) / 2 + 2} -12L${kneel}`);
            pipe(g, wash([92, 128, 176]), 8.4, `M${hip}L${(hip[0] + kneel[0]) / 2 + 2.6} -11.6`);
          }
          // For his next breath he leans back a little, and there the wind is not so strong.
          at(g, hip[0], hip[1], lean, 1, () => {
            inked(g, wash([92, 128, 176]), "M-6.6 -5H6.6L7 3.6H-7Z", 0.9);
            const flaps = (1 - breath) * Math.sin(swings(41));
            const vest = `M7 -1L6.8 -18Q6.4 -24 2 -25H-3Q-7 -24 -7.4 -16L-${9 + 2 * (1 - breath)} ${-3 + flaps}Q-3 1 7 -1Z`;
            inked(g, wash(ink.yellow), vest);
            inside(g, vest, () => line(g, white, 1.8, "M-12 -13.4Q0 -11.6 9 -13.4M-12 -8.6Q0 -6.8 9 -8.6"));
            line(g, rim, 0.9, vest);
            inked(g, skin.shade, "M-2.6 -27.6H3V-24Q0 -22 -2.6 -24Z", 0);
            at(g, 3 + 1.4 * (1 - breath), -36.6, -lean * 0.9 - 0.12 * breath, 1.24, () => side(g, { skin, hair: "short", ink: pick("#4b3a34", "#6d5f62"), isYoung: true }, { opens: 0.9 * sound + 0.08 * sound * Math.sin(s * 21) + 0.34 * breath, open: breath > 0.2 ? 0.9 : blinks(t, 2.2) * 0.9, blown: 1 - 0.55 * breath, flutter: swings(48), brows: 0.7 * sound }));
            arm(g, { from: [0, -20], to: [9 - 2 * breath, -2.4], half: 9.6, bends: [-1, 0.3] }, skin.skin, { colour: wash(ink.yellow), share: 0.56, wide: 6 }, (h) => inked(h, skin.skin, "M-1.4 -2.4Q4.6 -3.4 5 0Q4.6 3 -1.4 2.4Z", 0.7), 4);
          });
        });
        // What goes in is an a. What comes out again has corners.
        const voice = pick("rgba(70,150,160,1)", "rgba(140,212,214,1)");
        const [mouth, cage] = [x + 11, FAN - 5 - 17 * Math.sin(yaw)];
        for (let i = 0; i < 3; i++) {
          const k = (s * 1.1 + i / 3) % 1;
          const at0 = mouth + (cage - mouth) * k;
          g.globalAlpha = 0.8 * sound * Math.sin(k * Math.PI);
          line(g, voice, 1.3, `M${at0} ${MIDDLE + 1 - 4 - 5 * k}Q${at0 + 3 + 2 * k} ${MIDDLE + 1} ${at0} ${MIDDLE + 5 + 5 * k}`);
          g.globalAlpha = 1;
        }
        g.globalAlpha = 0.8 * sound;
        const out = FAN + 22 + 8 * Math.sin(yaw);
        const run = (s * 16) % 10;
        g.save();
        g.beginPath(); g.rect(out, MIDDLE - 14, 40, 28); g.clip();
        line(g, voice, 1.4, `M${out - 10 + run} ${MIDDLE}${"v-7h5v14h5v-7".repeat(6)}`);
        g.restore();
        g.globalAlpha = 1;
        // The ribbon on the cage.
        const flies = Math.cos(yaw);
        const from = [FAN - (4.4 + 17.6 * Math.sin(yaw)) * 0.5, MIDDLE - 18] as const;
        const waves = (k: number) => 2 * Math.sin(swings(45) - k * 5) * k;
        for (const [dy, colour] of [[0, ink.red], [2.6, ink.yellow]] as const) line(g, wash(colour), 1.7, `M${from[0]} ${from[1] + dy}Q${from[0] - 9 * flies} ${from[1] + dy - 2 + waves(0.5)} ${from[0] - 17 * flies} ${from[1] + dy + 1 + waves(0.8)}T${from[0] - 30 * flies} ${from[1] + dy + 3 + waves(1) + 6 * (1 - flies)}`);
      },
    },
  };
};
