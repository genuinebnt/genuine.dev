import { around, type Costume, type Drawing, type Part } from "../costume";
import { TAU, glow, haze, smooth, type Look, type Pen } from "../look";
import { at } from "../pen";
import { besideSign, onFacts, thinningOut, timerRing } from "../onTools";
import { onStrip, passed, places, traveller, type AlongStrip } from "../strip";
import { ghat } from "./ghat";
import { POWDERS, holiInks } from "./inks";
import { powder } from "./powder";
import { yard } from "./yard";

/** A box narrower than this has no room for what stands on it. */
const ROOMY = 420;

/** Holi on the site's own tools: the timer, the assistant, the clock, ⌘K and the progress line. */
export function tools(look: Look) {
  const { light, tone } = look;
  const { stone, lamp } = holiInks(look);
  const { ring, puff, plate, bowl, pot, drift, heap, plume } = powder(look);
  const { blossoms } = yard(look, false);
  const { parakeet } = ghat(look);

  /** Colour is let fall round the timer as its time goes by. */
  const timerPowder = (part: Part): Drawing => ({
    ...timerRing(part, (g, R, p, small) => {
      g.strokeStyle = tone(light ? 0.16 : 0.18);
      g.lineWidth = small ? 1.2 : 2.4;
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.stroke();
      ring(g, 0, 0, R, p, small ? 3 : 5.4, 4);
      if (p >= 1 && !small) POWDERS.slice(0, 5).forEach((ink, i) => puff(g, Math.cos(i * 1.257) * (R + 5), Math.sin(i * 1.257) * (R + 5), 9, ink, 0.6, i + 2));
    }),
    // The last puffs reach further than the ring's own surroundings.
    area: around(part.box, 18),
  });
  const welcome = (part: Part): Drawing =>
    besideSign(part, (g) => {
      g.fillStyle = thinningOut(g, -120, 240, stone, light ? 0.4 : 0.3);
      g.fillRect(-120, 0, 240, 2.6);
      if (!light) haze(g, 0, 1, 80, 7, 0, `rgb(${lamp})`, 0.2);
      drift(g, -104, 104, 0.6, 2.2, 5, 5);
      at(g, -76, 0.8, 0, 0.9, () => blossoms(g, 1));
      at(g, 78, 0.8, 0, 0.9, () => blossoms(g, 2));
      plate(g, 0, 1.4, 56, ["rose", "yellow", "teal", "orange", "violet"]);
      at(g, -44, 0.8, 0, 0.62, () => pot(g, "teal", 3));
      at(g, 44, 0.8, 0, 1, () => bowl(g, "rose", 5));
    });
  /** In place of the assistant's star while it works: a pinch of colour goes up from a bowl, each time another one. */
  const thinking = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 17, y: box.h / 2 - 20, w: 34, h: 34 },
    replaces: true,
    isSign: true,
    move: (g, t) => {
      const [x, y] = [box.w / 2, box.h / 2];
      const turn = (t / 2.4) % 5;
      const p = turn % 1;
      const ink = POWDERS[Math.floor(turn)];
      puff(g, x + Math.sin(p * 3) * 2, y - 2 - p * 9, 4 + p * 6, ink, Math.sin(p * Math.PI) * 0.95, Math.floor(turn) + 1);
      at(g, x, y + 10, 0, 1.1, () => bowl(g, ink, 2));
    },
  });
  const theDate = ({ box }: Part): Drawing => ({
    area: { x: -27, y: box.h - 30, w: 27, h: 32 },
    still: (g) => at(g, -13, box.h - 5, 0, 1.2, () => bowl(g, "rose", 3)),
  });
  /** The top of what opens over a page has colour lying on it at both ends. */
  const panel = ({ box }: Part): Drawing => ({
    area: { x: 0, y: -8, w: box.w, h: 34 },
    still: (g) => {
      const long = Math.min(190, box.w * 0.34);
      drift(g, box.r * 0.5 + 2, box.r * 0.5 + long, 0.2, 4.2, 4, 3);
      drift(g, box.w - box.r * 0.5 - long * 0.7, box.w - box.r * 0.5 - 2, 0.2, 3.4, 9, 3);
    },
  });

  /** ⌘K has the same edge, with pots and a plate of colour on its right end. */
  const search = (part: Part): Drawing => {
    const { box } = part;
    const edge = panel(part);
    return {
      area: { x: 0, y: -64, w: box.w, h: 90 },
      still: (g, ...rest) => {
        if (box.w > ROOMY) {
          at(g, box.w - 44, 0.4, 0, 0.86, () => blossoms(g, 1));
          plate(g, box.w - 96, 0.6, 58, ["rose", "yellow", "teal", "orange", "violet"]);
          at(g, box.w - 146, 0.4, 0, 0.9, () => pot(g, "rose", 4));
        }
        edge.still?.(g, ...rest);
      },
    };
  };
  /** A white step along the foot of the facts over ⌘K's rows, with colour lying on it. */
  const lead = (part: Part) =>
    onFacts(part, {
      ground: (g: Pen, x, w, floor) => {
        g.fillStyle = tone(light ? 0.24 : 0.2, stone);
        g.fillRect(x, floor - 5, w, 5);
        g.fillStyle = tone(light ? 0.5 : 0.36, stone);
        g.fillRect(x, floor - 5, w, 0.8);
        const each = 190;
        for (let i = 0; i * each < w; i++) {
          drift(g, x + i * each - 20, x + i * each + 150, floor - 4.6, 5 + (i % 2) * 1.6, i + 3, 4);
          heap(g, x + i * each + 60, floor - 4.6, 17, 9, POWDERS[(i * 2) % 5], i + 1);
          heap(g, x + i * each + 76, floor - 4.6, 12, 6, POWDERS[(i * 2 + 1) % 5], i + 2);
        }
      },
      stands: [
        (g) => at(g, 0, 0, 0, 0.96, () => blossoms(g, 1)),
        (g) => {
          at(g, -10, 0, 0, 1.05, () => pot(g, "yellow", 3));
          at(g, 14, 0, 0, 1.2, () => bowl(g, "rose", 5));
        },
        (g) => plate(g, 0, 0, 58, ["rose", "yellow", "teal", "orange", "violet"]),
      ],
    });
  const key = ({ box, index }: Part): Drawing => ({
    area: around(box, 5),
    still: (g) => drift(g, 2, box.w - 2, 0.4, 2.4, index + 4, 2),
  });

  /** Everything the reader has passed is coloured; a parakeet flies ahead of it, and the last heap goes up in a puff when the page is read. */
  const along: AlongStrip = (g, w, p) => {
    const tip = w * p;
    const each = 170;
    g.save();
    g.beginPath();
    g.rect(0, -22, tip, 24);
    g.clip();
    for (let i = 0; i * each < tip; i++) drift(g, i * each - 26, (i + 1) * each + 26, 0.8, 2.6 + (i % 3) * 0.6, i + 3, 3);
    g.restore();
    places(9, w, 128, (x, q, i) => {
      const grown = passed(x, tip - 26, 30);
      if (grown) heap(g, x, 0, (9 + q() * 4) * grown, (4.6 + q() * 1.6) * grown, POWDERS[(i * 2) % 5], i + 1);
    });
    const beat = p * 60;
    g.save();
    g.translate(traveller(w, p, 34), -8.4 + Math.sin(p * 40) * 1.4);
    g.scale(-1, 1);
    parakeet(g, 6, 0, 0.62, beat);
    g.restore();
    const done = smooth((p - 0.985) / 0.015);
    at(g, w - 11, 0.6, 0, 0.86, () => {
      g.globalAlpha = 0.6 + 0.4 * done;
      bowl(g, done > 0.5 ? "rose" : null, 2);
      g.globalAlpha = 1;
      if (done) {
        if (!light) glow(g, 0, -8, 14, lamp, 0.2 * done);
        puff(g, 0, -13, 7, "rose", 0.7 * done, 2);
        puff(g, -7, -11, 5, "yellow", 0.6 * done, 4);
      }
    });
  };
  /** Handfuls thrown in from both sides of the window behind ⌘K and from under it, one after another. */
  const thrownAcross = (g: Pen, w: number, h: number, p: number) => {
    const size = Math.min(3.2, w / 420);
    for (const [i, [x, y, dx, dy]] of ([[-0.01, 0.9, 40, -92], [1.01, 0.82, -44, -96], [0.3, 1.04, 26, -40], [0.99, 0.42, -34, -60], [0.02, 0.5, 38, -70], [0.7, 1.05, -30, -42]] as const).entries())
      at(g, w * x, h * y, 0, size, () => plume(g, [0, 0], dx, dy, 36, POWDERS[i % 5], (p - i * 0.07) / 0.65, i + 1));
  };
  const gust: Costume["gust"] = { words: ["holi", "colour", "color"], lasts: 4.2, draw: thrownAcross };
  return { timerPowder, welcome, thinking, theDate, panel, search, lead, key, gust, strip: onStrip(along) };
}
