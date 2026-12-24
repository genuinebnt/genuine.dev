import type { Alive } from "../alive";
import { kit } from "../kit";
import { glow, type Look, type Rgb } from "../look";
import { winterIcon } from "./icon";

/** The igloo's middle on the ice, its half width, and how high each row of blocks reaches. */
const IGLOO = { x: 964, y: 174, half: 25, rows: 6 };
const LAMP: Rgb = [255, 190, 104];

/** On the ice somebody builds an igloo, one row of blocks at a time. In the snow by the fox something small is asleep. */
export const winterAlive = (look: Look): Alive => {
  const { light } = look;
  const k = kit(look, light ? [70, 96, 140] : [170, 192, 226]);
  const block = light ? "#fbfdff" : "rgb(150,170,204)";
  const joint = light ? "rgb(146,176,214)" : "rgb(88,108,148)";
  const fur = k.wash([226, 122, 58], 0.94);
  const white = light ? "#fffaf4" : "#dfe2ea";
  const dark = light ? "#4a342c" : "#2a201e";

  const igloo: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y, half, rows } = IGLOO;
    const done = Math.min(rows, chapter);
    const lived = chapter > rows;
    if (done) k.disc(g, x + 3, y + 0.6, half + 7, light ? "rgba(110,150,200,.24)" : "rgba(0,0,0,.28)", 0, 3);
    // Blocks that wait for their turn, and the saw that cut them.
    if (!lived) for (const [dx, dy] of [[-42, 0], [-36, 0], [-39, -4.6]].slice(0, 3 - Math.floor((done / rows) * 2.5))) k.plate(g, x + dx, y - 4 + dy, 5.6, 4, 0.6, block, 0.5);
    const level = (i: number) => (Math.PI / 2) * (i / rows);
    for (let i = 0; i < done; i++) {
      const [low, high] = [level(i), level(i + 1)];
      const at = (a: number, side: number) => `${x + side * half * Math.cos(a)} ${y - half * 0.96 * Math.sin(a)}`;
      k.form(g, `M${at(low, -1)}L${at(high, -1)}Q${x} ${y - half * 0.96 * Math.sin(high) - 1.5} ${at(high, 1)}L${at(low, 1)}Z`, block, 0);
      const count = Math.max(1, 7 - i);
      let lines = `M${at(high, -1)}Q${x} ${y - half * 0.96 * Math.sin(high) - 1.5} ${at(high, 1)}M${at(low, -1)}L${at(high, -1)}M${at(low, 1)}L${at(high, 1)}`;
      for (let j = 1; j < count; j++) {
        const u = (j / count) * 2 - 1 + (i % 2 ? 0.09 : -0.05);
        lines += `M${x + u * half * Math.cos(low)} ${y - half * 0.96 * Math.sin(low)}L${x + u * half * Math.cos(high)} ${y - half * 0.96 * Math.sin(high) - 1}`;
      }
      k.draw(g, lines, 0.6, joint);
    }
    if (done < 2) return;
    // The way in, which is lit once the walls are closed: somebody works on inside.
    const lit = done === rows && look.hour.lamps > 0.3;
    if (lit) glow(g, x + 6, y - 5, 24, LAMP, light ? 0.4 : 0.55);
    k.form(g, `M${x - 3} ${y + 0.5}V${y - 8}A8.5 9 0 0 1 ${x + 14} ${y - 8}V${y + 0.5}Z`, block, 0.6);
    k.form(g, `M${x} ${y + 0.5}V${y - 6}A5.5 6 0 0 1 ${x + 11} ${y - 6}V${y + 0.5}Z`, lit ? `rgb(${LAMP})` : k.wash([62, 88, 132], light ? 0.8 : 0.5), 0.5);
    if (lived) {
      k.draw(g, `M${x - 16} ${y - 19}V${y - 33}`, 0.9);
      k.form(g, `M${x - 16} ${y - 33}l9 2.5-9 3Z`, k.wash([214, 72, 72], 0.94), 0.4);
    }
  };

  const cub: Alive["secret"]["draw"] = (g, found) => {
    const [x, y] = [1364, 173];
    /** Snow blown up against it: as bright as the bank at its ridge, and running out into the bank at both ends and below. */
    const drift = (h: number) => {
      const [ridge, foot] = light ? ["255,255,255", "236,243,251"] : ["136,150,178", "92,104,130"];
      const G = g.createLinearGradient(0, y - h, 0, y + 3);
      G.addColorStop(0, `rgb(${ridge})`);
      G.addColorStop(0.6, `rgb(${foot})`);
      G.addColorStop(1, `rgba(${foot},0)`);
      k.form(g, `M${x - 21} ${y + 0.6}C${x - 14} ${y} ${x - 12} ${y - h * 0.8} ${x - 5} ${y - h * 0.8}S${x + 4} ${y - h} ${x + 9} ${y - h * 0.9}S${x + 16} ${y} ${x + 24} ${y + 0.4}Q${x + 2} ${y + 6} ${x - 21} ${y + 0.6}Z`, G, 0);
    };
    const head = (isAwake: boolean) => {
      for (const way of [-1, 1]) {
        k.form(g, `M${way * 5.6} -1.5L${way * 6.2}-8.5L${way * 1.2}-4.5Z`, fur, 0.45);
        k.form(g, `M${way * 5} -3.5L${way * 5.5}-7L${way * 2.8}-4.5Z`, dark, 0);
      }
      k.form(g, "M-6.6-2Q-6-5.6 0-5.6T6.6-2Q5 2 0 4.6Q-5 2-6.6-2Z", fur, 0.45);
      k.form(g, "M-6.3-1.5Q-3-1.5-1 1.5L0 4.3Q-4.6 2-6.3-1.5ZM6.3-1.5Q3-1.5 1 1.5L0 4.3Q4.6 2 6.3-1.5Z", white, 0);
      if (isAwake) for (const way of [-1, 1]) k.disc(g, way * 2.7, -1.2, 0.8, dark, 0);
      else k.draw(g, "M-4-1.4q1.3 1.2 2.6 0M1.4-1.4q1.3 1.2 2.6 0", 0.6, dark);
      k.disc(g, 0, 4, 0.9, dark, 0);
    };
    if (!found) {
      // Curled up: its back behind its head, and the tip of its tail by its nose.
      k.form(g, `M${x - 2} ${y}Q${x} ${y - 10} ${x + 7} ${y - 9.6}Q${x + 14} ${y - 8.6} ${x + 14} ${y}Z`, fur, 0.45);
      k.at(g, x - 3, y - 4.4, 0.84, () => head(false), -0.12);
      k.form(g, `M${x + 3} ${y}Q${x + 4} ${y - 4.6} ${x - 1.4} ${y - 2.4}Q${x - 3} ${y - 1} ${x - 2} ${y + 1}Z`, white, 0.35);
      return drift(4);
    }
    if (found === 2) {
      // It sits up now, with its tail round its feet.
      k.form(g, `M${x + 5} ${y}Q${x + 17} ${y - 1} ${x + 14} ${y - 9}Q${x + 11} ${y - 5} ${x + 3} ${y - 5}Z`, fur, 0.5);
      k.form(g, `M${x + 14} ${y - 9}Q${x + 15.5} ${y - 5} ${x + 12} ${y - 3}Q${x + 11.5} ${y - 6} ${x + 14} ${y - 9}Z`, white, 0);
      k.form(g, `M${x - 5} ${y + 0.5}Q${x - 6} ${y - 10} ${x} ${y - 12}Q${x + 7} ${y - 9} ${x + 6} ${y + 0.5}Z`, fur, 0.5);
      k.form(g, `M${x - 3} ${y + 0.3}Q${x - 4} ${y - 8} ${x - 0.5} ${y - 10}Q${x + 2.5} ${y - 6} ${x + 1} ${y + 0.3}Z`, white, 0);
    }
    if (found === 1) k.form(g, `M${x + 1} ${y}Q${x + 3} ${y - 8} ${x + 9} ${y - 7.6}Q${x + 14} ${y - 7} ${x + 14} ${y}Z`, fur, 0.45);
    k.at(g, x, y - (found === 2 ? 14 : 7), 1, () => head(true));
    if (found === 1) drift(4);
  };

  return {
    icon: winterIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 186, y: h - 14, size: 0.9 } : { x: w - 520, y: h - 22, size: 1.35 }),
      board: (g) => {
        k.form(g, "M-2-14L2-14L2.4 1L-2.4 1Z", k.wash([120, 98, 86], 0.9), 0.5);
        k.plate(g, -17, -42, 34, 28, 2, k.wash([146, 118, 100], 0.9), 0.7);
        k.form(g, "M-18-41.5Q-18-45.5-12-45Q-6-47.5 1-46Q10-47.6 14-45Q18.5-45 18-41.5Q15-38 12-41.3Q10.5-35.5 8.5-41.3Q2-39.5-3-41.3Q-4.5-36-6.5-41.3Q-12-39.6-18-41.5Z", light ? "#ffffff" : "rgb(206,216,234)", 0.4);
        k.form(g, "M-8 1Q-5-3 0-2.6Q6-3 9 1Z", light ? "#ffffff" : "rgb(206,216,234)", 0);
      },
      face: { up: 26.5, size: 1.1, ink: light ? "#33251f" : "#eef4ff" },
    },
    tale: { chapters: IGLOO.rows + 2, draw: igloo },
    secret: { spot: { x: 1346, y: 146, w: 38, h: 30 }, draw: cub },
  };
};
