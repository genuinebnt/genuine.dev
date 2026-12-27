import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Who } from "./onBoard";

/** The chip the moth sits on, with its legs, and the middle of the moth. */
const CHIP = { from: 2, to: 94, y: -25 };
const MOTH = 48;
/** The lump of sugar on its cart, how much of it becomes the monument, and who does the work, and stands on a reel of thread. */
const SUGAR = { from: 114, to: 166, top: -62, low: -11, carved: 25 };
const ARTIST = { x: 190, y: -24 };
const SIZE = 0.92;
/** Three times a minute. In a round: when the monument is done, when it folds its wings, when it looks at it, shakes its head, when the cart is sent away and when it comes back, and when it sits as before. The minute begins when nearly everything is carved. */
const [ROUND, BEGINS] = [20, 6.8];
const [DONE, FOLDS, LOOKS, SHAKES, AWAY, BACK, AGAIN] = [8.4, 9.4, 10.6, 12, 14.4, 16, 17];
/** How long a blow of the hammer takes. */
const BLOW = 0.7;
/** The shelves behind: where each begins, how wide it is, and at which height its boards are. */
const RACKS = [[-316, 74, [-24, -48, -72, -94]], [-206, 92, [-20, -45, -70]], [-92, 66, [-26, -52, -78, -96]], [2, 40, [-22, -44, -66]], [96, 84, [-24, -50, -74]], [196, 60, [-20, -46, -70, -92]]] as const;

/** Glossary: the first bug gets its monument, of sugar. When that is done it folds its wings, looks at it, and shakes its head; and there comes the next lump. */
export const theFirstBug: MakeOwnPage = (look) => {
  const { ink, light, wash, rim, plate, rod, board, rays, led, person, faces, often, pale, near, hint, behind, pick } = onBoard(look);
  const artist: Who = { size: SIZE, head: { ...faces.red, glasses: rim }, coat: ink.blue, legs: ink.slate };
  const eye = pick("#33272c", "#17151a");
  const real = { wing: pick("#c9a27a", "#a98a6c"), wingDark: pick("#94694a", "#775a47"), wingPale: pick("#eed9b8", "#cdb698"), fur: pick("#e8d3b4", "#c4ad92"), furDark: pick("#b08d6a", "#8d725b"), eye, glint: "#ffffff", thick: 1 };
  const [white, grain, shaded, deep] = [pick("#ffffff", "#dcd9d6"), pick("#a8a5ac", "#8b8683"), pick("#cbcad4", "#a5a1a0"), pick("#77747f", "#5d5a5b")];
  /** The same moth in sugar. */
  const sugared: typeof real = { wing: pick("#ebebf1", "#d2cfcd"), wingDark: deep, wingPale: shaded, fur: white, furDark: deep, eye: deep, glint: white, thick: 2.6 };

  const boxes = (() => {
    const q = seeded(19);
    return RACKS.flatMap(([x, wide, boards]) => boards.flatMap((y) => {
      const found = [];
      for (let from = x + 5; from < x + wide - 12;) {
        const [w, h] = [9 + 14 * q(), 8 + 9 * q()];
        if (from + w > x + wide - 4) break;
        if (q() > 0.2) found.push({ x: from, y, w, h, isNear: q() < 0.5, lamp: q() < 0.4 ? Math.floor(4 * q()) : -1 });
        from += w + 4;
      }
      return found;
    }));
  })();
  const GRAINS = (() => { const q = seeded(7); return Array.from({ length: 34 }, () => [3 + 45 * q(), 3 + 45 * q(), 0.8 + 0.8 * q()] as const); })();
  const lampInks = [ink.leaf, ink.red, ink.gold, ink.blue];
  const flickers = boxes.findIndex(({ x, lamp }) => lamp >= 0 && x > -90);

  /** One of its wings, from its shoulder at 0, 0 to the right. */
  const wings = (g: Pen, spreads: number, { wing, wingDark, wingPale, eye, thick }: typeof real) => {
    at(g, 1, 3, 0.72 - 0.27 * spreads, 1, () => {
      plate(g, wingPale, "M0 -3Q18 -12 29 -4Q35 4 27 13Q14 18 2 6Z", 0.7 * thick);
      line(g, wingDark, 0.9, "M8 2Q18 4 26 0M8 5Q17 10 24 9");
    });
    at(g, 0, 0, 1.02 - 1.2 * spreads, 1, () => {
      plate(g, wing, "M0 -4.6Q22 -21 47 -19Q52 -17 49 -10Q45 2 30 6Q12 9 0 5.6Z", 0.8 * thick);
      g.save();
      g.clip(new Path2D("M0 -4.6Q22 -21 47 -19Q52 -17 49 -10Q45 2 30 6Q12 9 0 5.6Z"));
      line(g, wingPale, 3, "M41 -24Q36 -8 40 6");
      line(g, wingDark, 1.2, "M36 -24Q31 -8 35 8M12 -14Q9 -2 13 8M46 -22Q43 -8 46 2");
      oval(g, wingDark, 24, -6, 5.2);
      oval(g, wingPale, 24, -6, 3.4);
      oval(g, eye, 24, -6, 1.8);
      g.restore();
    });
  };

  /** The moth on its six feet, seen from the front: how far its wings are open, which way its head turns, and whether it says no. */
  const moth = (g: Pen, t: number, spreads: number, turns: number, shakes: number, of = real) => {
    const { wingPale, fur, furDark, eye, glint } = of;
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      g.translate(3.4, -3);
      wings(g, spreads, of);
      g.restore();
    }
    for (const side of [-1, 1]) for (const [dx, dy, kx] of [[14, 13.6, 13], [10, 14.2, 11.6], [5.6, 14.6, 8]] as const) {
      line(g, furDark, 1.7, `M${side * 3.4} ${dy - 9}Q${side * kx} ${dy - 10} ${side * dx} ${dy}`);
      line(g, furDark, 1.7, `M${side * dx} ${dy}h${side * 2}`);
    }
    fill(g, furDark, "M-6.4 -4C-8.8 6 -5.6 13.6 0 14.4C5.6 13.6 8.8 6 6.4 -4Z");
    fill(g, fur, "M-5.6 -4C-7.6 5 -5 12.6 0 13.4C5 12.6 7.6 5 5.6 -4Z");
    line(g, furDark, 0.9, "M-5.6 3Q0 5.6 5.6 3M-4.8 7.6Q0 9.8 4.8 7.6");
    const [hx, faces1] = [1.6 * turns + 1.6 * shakes, 1.8 * turns * (1 - Math.abs(shakes)) + 2 * shakes];
    at(g, hx, 0, 0.1 * turns, 1, () => {
      for (const side of [-1, 1]) at(g, side * 2.8, -17, side * (0.22 + 0.16 * often(t, 18, side)) - 0.12 * shakes, 1, () => {
        line(g, furDark, 1, `M0 0Q${side * 2} -7 ${side * 9} -11`);
        let teeth = "";
        for (let i = 1; i < 7; i++) {
          const [tx, ty] = [side * (0.6 + 1.35 * i * (0.6 + i * 0.075)), -1.4 - 1.65 * i];
          teeth += `M${tx} ${ty}l${side * 3} 1.2M${tx} ${ty}l${-side * 0.6} -3`;
        }
        line(g, furDark, 0.6, teeth);
      });
      oval(g, furDark, 0, -11.4, 9, 8);
      oval(g, fur, 0, -11.8, 8.3, 7.4);
      for (let i = -3; i <= 3; i++) oval(g, i % 2 ? wingPale : fur, i * 2.4, -4 - Math.abs(i) * 0.5, 2.6, 3);
      const open = blinks(t, 4.4) * (1 - 0.6 * Math.min(1, Math.abs(shakes)));
      for (const side of [-1, 1]) {
        oval(g, eye, side * 3.8 + faces1, -12.4, 2.9 - 0.3 * Math.max(0, side * faces1), 3.3 * open + 0.3);
        if (open > 0.4) oval(g, glint, side * 3.8 + faces1 + 0.8 + 0.6 * turns, -13.6, 1);
      }
      line(g, eye, 0.9, `M${-1.6 + faces1} -7.8q1.6 ${1.3 - 2.4 * Math.abs(shakes)} 3.2 0`);
    });
  };
  /** The lump of sugar, `carved` from its top down so far, from 0 to 1. What has been worked on already is the moth, the rest is still a lump. */
  const monument = (g: Pen, carved: number) => {
    const { from, to, top, low } = SUGAR;
    const cut = top + SUGAR.carved * carved;
    const rough = 2.6 * smooth(carved / 0.12) * (1 - smooth((carved - 0.86) / 0.14));
    const edge = Array.from({ length: 9 }, (_, i) => [from + (i / 8) * (to - from), cut + rough * (i % 2 ? 0.9 : -0.7) * (1 + 0.4 * Math.sin(i * 2.3))] as const);
    if (carved > 0) {
      g.save();
      g.clip(new Path2D(`M${from - 9} ${top - 30}H${to + 9}L${[...edge].reverse().map(([x, y]) => `${x} ${y + 0.6}`).join("L")}Z`));
      at(g, (from + to) / 2, top + SUGAR.carved - 7.4, 0, 0.5, () => moth(g, 0, 0.94, 0, 0, sugared));
      g.restore();
    }
    const lump = `M${from + 1.4} ${low}Q${from} ${low} ${from} ${low - 1.4}V${edge[0][1]}L${edge.map((p) => p.join(" ")).join("L")}V${low - 1.4}Q${to} ${low} ${to - 1.4} ${low}Z`;
    plate(g, white, lump, 0.9);
    g.save();
    g.clip(new Path2D(lump));
    fill(g, shaded, `M${to - 9} ${low + 2}V${top - 6}H${to + 2}V${low + 2}ZM${from - 2} ${low - 4}H${to + 2}V${low + 2}H${from - 2}Z`);
    for (const [x, y, size] of GRAINS) fill(g, grain, `M${from + x} ${low - y}h${size}v${size}h${-size}Z`);
    g.restore();
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // Shelf after shelf of parts nobody has asked for lately.
          for (const [x, wide, boards] of RACKS) {
            fill(g, pale, `M${x} -4V-98h3V-4ZM${x + wide - 3} -4V-98h3V-4Z`);
            for (const y of boards) fill(g, pale, `M${x} ${y}h${wide}v2.6h${-wide}Z`);
          }
          for (const { x, y, w, h, isNear, lamp } of boxes) {
            fill(g, isNear ? near : pale, `M${x} ${y}v${-h}h${w}v${h}Z`);
            if (lamp >= 0) oval(g, hint(lampInks[lamp], light ? 0.5 : 0.5), x + 3.6, y - 3.8, 1.4);
          }
          rays(g, [[-240, 17], [-40, 14], [150, 20]]);
        });
        board(g, 81);
        led(g, -34, FLOOR + 1, 62);
        // A chip on its many legs is wide enough for it.
        const { from, to, y } = CHIP;
        const [body, bodyDark] = [wash([84, 94, 110], 0.86, 0.66), wash([62, 70, 86], 0.95, 0.5)];
        for (let x = from + 7; x < to; x += 11.4) plate(g, wash(ink.tin, 0.7, 0.8), `M${x - 2.6} -11V-7L${x - 3.6} ${FLOOR + 1}H${x + 3.6}L${x + 2.6} -7V-11Z`, 0.7);
        plate(g, body, `M${from} -10V${y + 4}L${from + 5} ${y - 2}H${to - 5}L${to} ${y + 4}V-10Z`, 0.9);
        fill(g, bodyDark, `M${from + 0.4} -10V-13H${to - 0.4}V-10Z`);
        line(g, light ? "rgba(255,255,255,.4)" : "rgba(255,255,255,.18)", 1, `M${from + 6} ${y + 3}H${to - 6}`);
      },
      moves: (g, t) => {
        const box = boxes[flickers];
        if (box) behind(g, () => {
          // One of them has seen better days.
          const on = 0.5 + 0.5 * often(t, 31) * often(t, 17, 1);
          g.globalAlpha = on;
          oval(g, hint(lampInks[box.lamp], light ? 0.9 : 0.95), box.x + 3.6, box.y - 3.8, 2.1);
          g.globalAlpha = 1;
        });

        const u = (t + BEGINS) % ROUND;
        const isFolded = smooth((u - FOLDS) / 0.7) * (1 - smooth((u - AGAIN) / 0.9));
        const spreads = 1 - isFolded + 0.04 * often(t, 24);
        const looks = smooth((u - LOOKS) / 0.5) * (1 - smooth((u - AWAY - 0.8) / 0.6));
        const says = (u - SHAKES) / 2;
        const shakes = says > 0 && says < 1 ? Math.sin(says * TAU * 3) * Math.sin(Math.PI * says) : 0;
        at(g, MOTH + 2.4 * looks, CHIP.y - 16.4 - 0.6 * spreads, 0.05 * looks, 1.06, () => moth(g, t, spreads, looks, shakes));

        // The cart: two buttons on each side, and a lump of sugar that is no longer one. It rolls away with the old one, and comes with a new one.
        const carved = Math.min(1, Math.max(0, u / DONE));
        const far = 126 * (u < BACK ? smooth((u - AWAY) / 1.5) : 1 - smooth((u - BACK) / 2));
        const { from, to, top: upper, low } = SUGAR;
        at(g, far, 0, 0, 1, () => {
          monument(g, u > BACK ? 0 : carved);
          plate(g, wash([214, 176, 120], 0.96, 0.7), `M${from - 5} ${low}H${to + 5}V${low + 3.4}H${from - 5}Z`, 0.8);
          for (const x of [from + 6, to - 6]) {
            oval(g, rim, x, -7, 4.7);
            oval(g, wash(ink.leaf, 0.9, 0.76), x, -7, 4);
            for (const a of [0.8, 2.37, 3.94, 5.5]) oval(g, rim, x + 1.5 * Math.cos(a + far / 4.4), -7 + 1.5 * Math.sin(a + far / 4.4), 0.55);
          }
        });

        // Who works on it stands on a reel of thread, and the cart goes past behind it.
        const { x: stands, y: high } = ARTIST;
        plate(g, wash(ink.plum, 0.8, 0.7), `M${stands - 11} -5V${high + 4}H${stands + 11}V-5Z`, 0.8);
        line(g, wash(ink.plum, 1, 0.54), 0.8, [0, 1, 2, 3, 4].map((i) => `M${stands - 11} ${high + 7.4 + i * 2.7}l22 -2`).join(""));
        for (const y of [high - 0.6, -7]) plate(g, wash([226, 190, 138], 0.96, 0.72), `M${stands - 15} ${y + 1.4}Q${stands - 15} ${y} ${stands - 13} ${y}H${stands + 13}Q${stands + 15} ${y} ${stands + 15} ${y + 1.4}V${y + 4.6}H${stands - 15}Z`, 0.8);

        // Who carves it: one blow after the other, then is proud, and sends for a new one.
        const works = smooth(u / 0.4) * (1 - smooth((u - DONE) / 0.4));
        const proud = smooth((u - DONE - 0.2) / 0.4) * (1 - smooth((u - SHAKES - 0.3) / 0.4));
        const sends = smooth((u - AWAY + 0.4) / 0.4) * (1 - smooth((u - AWAY - 1) / 0.5));
        const measures = smooth((u - BACK - 2) / 0.5) * (1 - smooth((u - ROUND + 0.6) / 0.5));
        const glances = works * momentOf(u % 2.8, [1.5], 0.7, 0.2);
        const beat = (u % BLOW) / BLOW;
        // It is lifted slowly and comes down at once.
        const lifted = works * (beat < 0.72 ? smooth(beat / 0.72) : 1 - smooth((beat - 0.72) / 0.2));
        const inHand = ([px, py]: Place): Place => [(px - ARTIST.x) / SIZE, (py - ARTIST.y) / SIZE];
        const cut = upper + SUGAR.carved * carved;
        const onChisel = inHand([to + 8, cut + 1.4]);
        const right = mix(mix(mix(mix([-10, -18], onChisel, works), [-10.6, -20], proud), [-12, -27], sends), [-13.4, -36], measures);
        const left = mix(mix(mix([9.4, -15], mix([onChisel[0] + 13, onChisel[1] + 5.4], [14, -30], lifted), works), [10, -21], proud), [15, -29], sends);
        // Crumbs fly from each blow, and are gone before they lie on the floor.
        if (works > 0.5) for (let i = 0; i < 4; i++) {
          const k = ((u + BLOW * 0.08) % BLOW) / BLOW;
          g.globalAlpha = (1 - smooth((k - 0.6) / 0.4)) * smooth(k / 0.05);
          const [dx, dy] = [-9 + 6.5 * i, -11 - 4 * (i % 2)];
          plate(g, white, `M${to - 3 + dx * k * 1.6} ${cut + dy * k * 1.6 + 26 * k * k}h2.4v2.2h-2.4Z`, 0.5);
          g.globalAlpha = 1;
        }
        person(g, ARTIST.x, ARTIST.y, artist, {
          lean: -0.05 + 0.09 * proud + 0.05 * lifted, hands: [right, left], elbows: [[-0.2, 1], [1, 0.6]],
          mood: {
            gaze: mix(mix(mix([-0.8, 0.1], [-0.9, -0.2], Math.max(glances, measures)), [-0.7, -0.1], proud), [0.8, 0], sends), open: blinks(t, 9), laughs: 0.9 * proud,
            says: 0.4 * momentOf(u, [SHAKES + 0.5], 1.6, 0.4), brows: 0.9 * momentOf(u, [SHAKES + 0.4], 2, 0.4) + 0.4 * measures,
          },
        }, ([chisel, hammer]) => {
          at(g, ...chisel, 1.1 * proud + 0.8 * (1 - works) * (1 - proud), 1, () => {
            line(g, rim, 2.8, "M-7 0H-1");
            line(g, wash(ink.tin, 0.7, 0.86), 1.5, "M-7 0H-1");
            rod(g, wash(ink.gold, 0.96, 0.84), 2, "M0 0H4.6");
          });
          at(g, ...hammer, mix([0.4, 0], [-0.75 + 1.3 * lifted, 0], works)[0], 1, () => {
            rod(g, wash([214, 176, 120], 0.96, 0.76), 1.5, "M0 3V-8");
            plate(g, wash(ink.slate, 0.8, 0.74), "M-5 -11.4H4V-6.6H-5Z", 0.7);
          });
        });
        // A cap of folded paper keeps the sugar off the hair.
        at(g, ARTIST.x - 0.4, ARTIST.y - 49.4 * SIZE, -0.06, 1, () => {
          plate(g, white, "M-10.6 3.4L-7.4 -4.6Q0 -7 7.4 -4.6L10.6 3.4Q0 .4 -10.6 3.4Z", 0.8);
          line(g, grain, 0.8, "M-7 -3.4L0 1.6L7 -3.4");
        });
      },
    },
  };
};
