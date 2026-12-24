import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, type Look } from "../look";
import { EVENING_LAMP } from "../twilight";
import { clockworkIcon } from "./icon";
import { BRASS, LAMP, ROSE, SLATE, STONE, WOOD, clockThings } from "./things";

/** The bell tower's middle, the top of the viaduct it stands behind, and how high one course of stone is. */
const TOWER = { x: 1025, y: 145, half: 8, course: 9, courses: 5 };

/** Behind the viaduct a bell tower goes up inside its scaffold. On the railing sits a bird that has run down. */
export const clockworkAlive = (look: Look): Alive => {
  const { light, isLit, hue, mid, lit, glass, metal } = clockThings(look);
  const near = kit(look, light ? [44, 54, 78] : [150, 160, 188]);

  const tower: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y, half, course, courses } = TOWER;
    const done = Math.min(courses, chapter);
    const top = y - done * course;
    const poles = chapter < 9;
    if (poles) {
      const up = Math.min(y - 60, top - 9);
      const beams = [0, 1, 2, 3, 4, 5].map((i) => y - 11 * (i + 1)).filter((level) => level > up - 2);
      mid.draw(g, `M${x - half - 4} ${y}V${up}M${x + half + 4} ${y}V${up}${beams.map((level) => `M${x - half - 6} ${level}H${x + half + 6}`).join("")}M${x - half - 4} ${y}L${x + half + 4} ${y - 22}M${x + half + 4} ${y - 22}L${x - half - 4} ${y - 44}`, 0.7, hue(WOOD, 0.3));
    }
    for (let i = 0; i < done; i++) {
      const at = y - (i + 1) * course;
      mid.plate(g, x - half, at, half * 2, course, 0, hue(STONE, 0.3, i % 2 ? 0.05 : 0), 0.5);
      mid.plate(g, x + half * 0.4, at, half * 0.6, course, 0, hue(STONE, 0.3, 0.18), 0);
      if (i === 1 || i === 2) mid.form(g, `M${x - 1.6} ${at + 7.4}V${at + 3.6}a1.6 1.6 0 0 1 3.2 0V${at + 7.4}Z`, glass(x + i * 9, hue(SLATE, 0.2), lit(0.7)), 0.4);
    }
    // The stage the bell will hang in, its roof, then the bell and the dial.
    if (chapter > 5) {
      mid.plate(g, x - half - 1.4, top - 1.6, half * 2 + 2.8, 2.2, 0.4, hue(STONE, 0.3, 0.1), 0.5);
      mid.draw(g, `M${x - half + 1} ${top - 1.6}v-10M${x + half - 1} ${top - 1.6}v-10`, 1.8, hue(STONE, 0.3, 0.06));
      mid.draw(g, `M${x - half} ${top - 11.6}H${x + half}`, 1.4, hue(STONE, 0.3, 0.1));
    }
    if (chapter > 6) {
      mid.form(g, `M${x - half - 2} ${top - 11.6}Q${x - 2} ${top - 17} ${x} ${top - 29}Q${x + 2} ${top - 17} ${x + half + 2} ${top - 11.6}Z`, hue([112, 160, 146], 0.25), 0.6);
      mid.disc(g, x, top - 30, 1.2, metal.brass, 0.4);
    }
    if (chapter > 7) {
      if (isLit(x)) glow(g, x, top - 6, 13, light ? EVENING_LAMP : LAMP, light ? 0.7 : 0.4);
      mid.form(g, `M${x - 3.8} ${top - 2.8}Q${x - 2.4} ${top - 4.6} ${x - 2.2} ${top - 7.4}A2.2 2.2 0 0 1 ${x + 2.2} ${top - 7.4}Q${x + 2.4} ${top - 4.6} ${x + 3.8} ${top - 2.8}Z`, metal.brass, 0.5);
      mid.disc(g, x, top - 2.4, 0.9, metal.deep, 0);
    }
    if (chapter > 9) {
      if (isLit(x + 1)) glow(g, x, top + 6, 15, light ? EVENING_LAMP : LAMP, light ? 0.8 : 0.4);
      mid.disc(g, x, top + 6, 5, metal.enamel, 0.8);
      mid.draw(g, `M${x} ${top + 6}V${top + 2.4}M${x} ${top + 6}L${x + 2.4} ${top + 7.4}`, 0.8, metal.ink);
    }
    // Somebody has moved in: swifts by day, an owl by night.
    if (chapter > 10 && light) for (const [dx, dy] of [[-13, -20], [-17, -15], [14, -24]]) near.draw(g, `M${x + dx - 3} ${top + dy - 1.4}q1.6-1.4 3 .8q1.4-2.2 3-.8`, 0.7);
    if (chapter > 10 && !light) {
      const [ox, oy] = [x + half + 6, top - 0.8];
      mid.draw(g, `M${x + half} ${oy}H${ox + 3}`, 1.2, hue(WOOD, 0.3, 0.1));
      near.form(g, `M${ox - 2} ${oy}Q${ox - 2.6} ${oy - 4} ${ox - 1.8} ${oy - 6.8}L${ox - 0.8} ${oy - 6}H${ox + 0.8}L${ox + 1.8} ${oy - 6.8}Q${ox + 2.6} ${oy - 4} ${ox + 2} ${oy}Z`, hue(WOOD, 0.3, 0.1), 0.4);
      for (const side of [-0.8, 0.8]) near.disc(g, ox + side, oy - 4.6, 0.6, `rgb(${LAMP})`, 0);
    }
  };

  const bird: Alive["secret"]["draw"] = (g, found) => {
    const tin = light ? hue([112, 160, 160]) : "rgb(116,164,160)";
    near.at(g, 1182, 167.6, 0.52, () => {
      near.at(g, 0, 0, 1, () => {
        near.draw(g, "M-1.4-2V.4M1.6-2V.4", 0.7);
        near.form(g, "M-5-4L-12.4-2.4L-11.4-5.4L-5-7.4Z", tin, 0.5);
        near.form(g, "M-6-5C-6-9.6-2-11 0-11.4C.4-15.6 7.6-15.6 7.6-11C7.8-5 4-1.4-.4-1.4C-3.4-1.4-6-2.8-6-5Z", tin, 0.6);
        near.form(g, "M-4-6.4C-1.6-9 1.6-7.6 2-5C0-3-3-3.4-4-6.4Z", metal.brass, 0.5);
        for (const [x, y] of [[-2, -5.6], [0, -5]]) near.disc(g, x, y, 0.4, metal.ink, 0);
        // Its beak opens once it is wound.
        near.form(g, found ? "M7.4-12.4L11.4-13.8L8-10.8ZM7.6-10.8L10.6-9.4L7.4-9.2Z" : "M7.4-12L11.2-10.8L7.4-9.8Z", metal.brass, 0.4);
        if (found) near.disc(g, 4.6, -12, 0.9, metal.ink, 0);
        else near.draw(g, "M3.6-11.8h2", 0.7, metal.ink);
        // The key in its back.
        near.draw(g, "M-3-9.8L-5.4-13", 1, metal.deep);
        near.draw(g, "M-5.4-13A1.7 1.7 0 1 1-8-14.6M-5.4-13A1.7 1.7 0 1 1-4.4-16", 0.9, metal.brass);
      }, found ? -0.14 : 0.16);
      if (!found) return;
      near.draw(g, "M15-15V-21L19-22V-16M22-20V-26", 0.8);
      for (const [x, y] of [[14, -15], [18, -16], [21, -20]]) near.disc(g, x, y, 1.4, near.line, 0, 1);
      // A real one has come to listen.
      if (found === 2)
        near.at(g, 27, 0, -0.9, () => {
          near.draw(g, "M-1-2V.4M1.4-2V.4", 0.7);
          near.form(g, "M-5-4L-11-1.6L-10-4.4L-5-7Z", light ? hue([134, 108, 92]) : "rgb(150,120,98)", 0.5);
          near.form(g, "M-6-5C-6-9 0-10 1-11.6C2.4-14.6 7.6-14 7.6-10.4C7.6-5 4-1.4 0-1.4C-3.4-1.4-6-2.8-6-5Z", light ? hue([164, 132, 110]) : "rgb(188,156,130)", 0.6);
          near.form(g, "M7.4-9.4C7-5 4-1.8 .6-1.6C2-5 4.6-8 7.4-9.4Z", hue(ROSE), 0);
          near.form(g, "M7.4-11.4L10.4-10.4L7.4-9.4Z", hue(BRASS), 0.4);
          near.disc(g, 4.8, -11, 0.8, metal.ink, 0);
        });
    });
  };

  return {
    icon: clockworkIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 224, y: h - 12, size: 0.9 } : { x: w - 489, y: h - 22, size: 1.35 }),
      board: (g) => {
        // An enamel plate on an iron post, held by two brass screws.
        near.plate(g, -1.6, -50, 3.2, 51, 0.6, hue([70, 80, 100]), 0.6);
        near.form(g, "M-6 1Q-5-3-1.6-5H1.6Q5-3 6 1Z", hue([70, 80, 100]), 0.6);
        near.disc(g, 0, -51, 2.4, metal.brass, 0.6);
        near.plate(g, -18, -46, 36, 30, 3, light ? "#2f4a78" : "rgb(48,70,116)", 0.8);
        near.plate(g, -16, -44, 32, 26, 2, metal.enamel, 0.4);
        for (const x of [-13.4, 13.4]) near.disc(g, x, -31, 1.1, metal.brass, 0.4);
      },
      face: { up: 31, size: 1.1, ink: "#2f3a56" },
    },
    tale: { chapters: 12, draw: tower },
    lamps: leftOut("The lamplighter starts with the lamp on the terrace; windows, tram and the great dial are lit where they are drawn."),
    secret: { spot: { x: 1172, y: 150, w: 28, h: 20 }, draw: bird },
  };
};
