import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, type Look } from "../look";
import { EVENING_LAMP } from "../twilight";
import { ninjaIcon } from "./icon";
import { ninjaThings } from "./things";

/** The posts along the steps in the cliff, from the ledge at the bottom to the top. */
const STEPS: readonly (readonly [x: number, y: number])[] = [[1256, 172], [1247, 164], [1237, 157], [1227, 150], [1231, 143], [1239, 137], [1247, 130], [1253, 123], [1248, 115], [1241, 108]];

/** Somebody hangs a lantern a week along the steps in the cliff, and nobody has seen who. On the first cliff a rice ball has been put out. */
export const ninjaAlive = (look: Look): Alive => {
  const { light, tone, isLit } = look;
  const { ink, white, dark } = ninjaThings(look);
  const k = kit(look, ink.line);

  const steps: Alive["tale"]["draw"] = (g, chapter) => {
    const hung = Math.min(STEPS.length, chapter + 1);
    if (hung > 1) k.draw(g, STEPS.slice(0, hung).map(([x, y], i) => (i ? `Q${(x + STEPS[i - 1][0]) / 2} ${(y + STEPS[i - 1][1]) / 2 - 5} ${x} ${y - 9}` : `M${x} ${y - 9}`)).join(""), 0.4);
    STEPS.slice(0, hung).forEach(([x, y], i) => {
      k.draw(g, `M${x} ${y}v-10`, 0.9, k.wash(ink.wood, 1));
      // By day they hang there red; by night each is a light.
      const isOn = isLit(x + y);
      if (isOn && light) glow(g, x, y - 6.4, 13, EVENING_LAMP, 0.8);
      else if (isOn) k.lamp(g, x, y - 6.4, 1.4, i % 3 === 2 ? ink.red : ink.lamp, 1, 11);
      k.form(g, `M${x - 1.6} ${y - 9}h3.2q1.7 2.6 0 5.2h-3.2q-1.7-2.6 0-5.2Z`, light ? (isOn ? "#ff9a4c" : k.wash(i % 3 === 2 ? ink.gold : ink.red, 0.95)) : isOn ? `rgb(${i % 3 === 2 ? "255,170,130" : ink.lamp})` : tone(0.5, ink.red), 0.4);
    });
    // The last weeks: a feast at the top, and a glimpse of who it was.
    if (chapter > STEPS.length - 1) {
      k.draw(g, "M1254 100.6V84", 1, k.wash(ink.wood, 1));
      k.form(g, "M1254.6 84.6h7q-1.4 4.6.4 9h-7.4Z", k.wash(ink.red, 0.94), 0.5);
      k.disc(g, 1258, 89, 1.7, light ? "#fff" : "#f6e8d0", 0);
    }
    if (chapter > STEPS.length) {
      // They lie at the brink and look down, both hands in the grass.
      k.at(g, 1280, 100.4, 0.9, () => {
        k.form(g, "M-7.4 .6Q-7-3.6-2.6-4H2.6Q7-3.6 7.4 .6Z", k.wash(ink.cloth, 1), 0.5);
        k.draw(g, "M3.6-7.4Q8-9.6 10.6-7Q8-7.4 5.4-5.4", 1.4, k.wash(ink.red, 1));
        k.disc(g, 0, -4.6, 4.2, k.wash(ink.cloth, 1), 0.5);
        k.form(g, "M-4-6h8v2.4h-8Z", light ? "#f6d9bd" : "rgb(214,184,164)", 0);
        for (const way of [-1, 1]) {
          k.disc(g, way * 1.6, -4.8, 0.55, dark, 0);
          k.plate(g, way * 6.4 - 1.3, -0.4, 2.6, 2.8, 1.2, k.wash(ink.cloth, 1), 0.4);
        }
      });
    }
  };

  const snack: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1145, 131.2, 0.62, () => {
      const leaf = () => k.form(g, "M-10 0C-6-3 7-3 11-.4C6 2-6 2-10 0Z", k.wash(ink.bamboo, 0.95), 0.5);
      const ball = (x: number, s: number) =>
        k.at(g, x, -0.6, s, () => {
          k.form(g, "M-6.6-1C-7.4-3-2-11 0-11C2-11 7.4-3 6.6-1C6-.2-6-.2-6.6-1Z", white, 0.6);
          k.form(g, "M-2.8-4.6L2.8-4.6L3-.3L-3-.3Z", dark, 0.3);
        });
      leaf();
      if (!found) return ball(0, 1);
      if (found === 1) {
        // Gone while nobody looked, but for a few grains.
        for (const [x, y] of [[-4, -0.8], [-1, 0.2], [2, -1], [5, 0]]) k.disc(g, x, y, 0.8, white, 0.3, 0.5);
        // Only prints in the moss say which way it went.
        for (const [x, y] of [[12, -0.4], [15.6, 1], [19, 0.6]]) k.disc(g, x, y, 1.2, dark, 0, 0.6);
        return;
      }
      // In its place: a throwing star, polished, and a folded crane to say thanks.
      k.at(g, -5, -3.4, 1, () => k.form(g, "M0-5L1.4-1.4L5 0L1.4 1.4L0 5L-1.4 1.4L-5 0L-1.4-1.4Z", k.wash(ink.gold, 1), 0.5), 0.3);
      k.form(g, "M1-1L7-9L8.4-3ZM8.4-3L13.4-8.4L14.8-7L13.2-6.4L10-1L1-1ZM1-1L-1-5.4L4.4-3.4Z", light ? "#fffdf8" : "rgb(236,232,236)", 0.5);
      k.form(g, "M4-3L7-9L8.4-3L6-1Z", k.wash(ink.red, 0.85), 0.35);
    });

  return {
    icon: ninjaIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 12 : 22), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        // A scroll hung in a frame of bamboo.
        const cane = k.wash(ink.bamboo, 0.95);
        for (const x of [-20, 17.4]) {
          k.plate(g, x, -50, 2.8, 51, 1, cane, 0.6);
          k.draw(g, `M${x} -34h2.8M${x} -18h2.8`, 0.6);
        }
        k.plate(g, -23, -48, 46, 2.8, 1.2, cane, 0.6);
        k.draw(g, "M-9-45.4L0-42M9-45.4L0-42", 0.5);
        k.plate(g, -14, -42, 28, 28, 0.4, light ? "#fdf6e4" : "rgb(222,210,190)", 0.6);
        for (const y of [-43.4, -15.4]) k.plate(g, -16, y, 32, 3, 1.4, k.wash(ink.red, 0.9), 0.6);
      },
      face: { up: 28, size: 1.05, ink: "#2f3548" },
    },
    tale: { chapters: STEPS.length + 2, draw: steps },
    lamps: leftOut("The lanterns on the way up, on the steps and behind the paper walls are lit where they hang, one after the other."),
    secret: { spot: { x: 1132, y: 116, w: 26, h: 20 }, draw: snack },
  };
};
