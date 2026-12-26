import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Face, type Reader } from "./readers";

/** How high the board of the table is, and where the three of them sit at it. */
const BOARD = -31;
const SEATS = [42, 112, 184] as const;
/** When each of them turns a page, and is quiet for a moment. */
const TURNS = [5, 11.4, 16.6] as const;

/** Topics: three read at one table, and each of them is somewhere else: in the snow, on the high seas, and among crocodiles. */
export const eachInAnotherBook: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, inside, floor, readingLamp, white, paper, dark, skins, pick, burns, hint, dusk, pale, near, behind } = room;
  const { front } = readers(room);
  const wood = wash(ink.wood);
  const [stocking, stripe, shoe] = [white, wash([214, 104, 96]), wash([64, 132, 138])];
  const sea = pick("#4f86a8", "#3d6780");
  const WINDOWS = [-196, -146, -96, -46].map((x) => `M${x} -44V-88Q${x} -106 ${x + 15} -106Q${x + 30} -106 ${x + 30} -88V-44Z`);

  type Figure = { who: Reader; top: string; low: string; cover: string; picture: (g: Pen) => void };
  const three: readonly Figure[] = [
    {
      who: { skin: skins.fair, hair: "furHat", ink: pick("#6f5442", "#5d483a"), hat: wash([122, 94, 76]), band: wash([190, 166, 138]), moustache: pick("#7d5c46", "#69503f") },
      top: wash([112, 124, 146]), low: wash([92, 88, 98]), cover: pick("#7fb2d4", "#5d8aa8"),
      picture: (g) => {
        fill(g, white, "M-17 -2L-7 -17L-3 -11.6L4 -20L17 -2Z");
        line(g, soft, 0.7, "M-7 -17L-4.6 -9L-7.4 -5M4 -20L6 -11L3 -7M-3 -11.6L-1.4 -7");
        for (const [x, y] of [[-12, -17], [-2, -18.6], [12, -17], [-14, -10], [11, -11.6]] as const) oval(g, white, x, y, 0.9);
      },
    },
    {
      who: { skin: skins.tan, hair: "curly", ink: pick("#3f3431", "#4b403d"), beard: pick("#3f3431", "#4b403d") },
      top: wash([84, 112, 132]), low: wash([116, 104, 92]), cover: pick("#efe0b8", "#bfae88"),
      picture: (g) => {
        fill(g, sea, "M-18 0V-6Q-14 -9 -10 -6T-2 -6T6 -6T14 -6L18 -7V0Z");
        inked(g, wash(ink.oxblood), "M-12 -9L-9 -7.6H8L13 -10L9.6 -3.4Q0 -1.6 -8.6 -3.4Z", 0.6);
        for (const [x, w] of [[-5, 5], [4, 6]] as const) { line(g, rim, 0.8, `M${x} -8V-19.6`); inked(g, white, `M${x - w} -18.6H${x + w}Q${x + w - 1.6} -14 ${x + w} -9.4H${x - w}Q${x - w + 1.6} -14 ${x - w} -18.6Z`, 0.6); }
      },
    },
    {
      who: { skin: skins.warm, hair: "bun", ink: pick("#cdc8c4", "#aba6a5"), glasses: "round" },
      top: wash([172, 124, 142]), low: wash([134, 112, 140]), cover: pick("#f0b26a", "#bf8a52"),
      picture: (g) => {
        // Nothing of it moves. That is how they do it.
        const green = wash([98, 146, 88]);
        fill(g, wash([176, 74, 66], 0.95, 0.86), "M-7 -6L16 -13L15 -2.6L-7 -5Z");
        inked(g, green, "M-20 2V-14Q-13 -17.6 -8.6 -16.6Q-8 -20.4 -4.6 -20Q-1.6 -19.6 -1.4 -16.4L13 -17.6Q17.4 -17.4 16.6 -14.6Q16 -12.4 12.6 -12.2L-3 -8.4Q-6 -6.6 -3.4 -5.2L13.6 -4Q17 -3.4 16 -.4L15 2Z", 0.8);
        fill(g, white, "M12.8 -12.2l-1.6 4.2l-1.8 -3.4l-1.8 4.2l-1.8 -3.4l-1.8 4.2l-1.8 -3.4l-1.7 3.8l-1.5 -3ZM14 -4l-1.8 -3.6l-1.7 3.4l-1.8 -3.6l-1.7 3.4l-1.8 -3.4l-1.7 3.2l-1.7 -3l-1.5 2.8Z");
        oval(g, white, -4.8, -16.8, 2.1); oval(g, dark, -4.2, -16.8, 1.05); oval(g, dark, 14, -16, 0.7);
      },
    },
  ];

  /** A book held up with its picture to us, its foot at 0, 0. `turning` is how far the page is that goes over behind it. */
  const held = (g: Pen, { cover, picture }: Figure, turning: number) => {
    inked(g, paper, "M-16 -20Q-8 -24.6 0 -21Q8 -24.6 16 -20V-2H-16Z", 0.7);
    if (turning > 0.01 && turning < 0.99) { const x = 15 * Math.cos(turning * Math.PI); inked(g, paper, `M0 -20Q${x * 0.5} ${-25 - 7 * Math.sin(turning * Math.PI)} ${x} ${-21 - 7 * Math.sin(turning * Math.PI)}V-14H0Z`, 0.6); }
    const board = "M-18 -21H18V0H-18Z";
    inked(g, cover, board, 1);
    inside(g, board, () => picture(g));
    line(g, rim, 1, board);
    line(g, soft, 0.6, "M0 -21V0");
  };
  const mug = (g: Pen, x: number, colour: string, t: number, lean = 0) => at(g, x, BOARD, lean, 1, () => {
    pipe(g, colour, 1.6, "M4 -8Q8 -8 7.4 -5T4 -2.4", 1.5);
    inked(g, colour, "M-4.6 -10H4.6V-1Q4.6 0 3.6 0H-3.6Q-4.6 0 -4.6 -1Z", 0.8);
    const w = (k: number) => 1.5 * Math.sin((t / 60) * TAU * 14 + k);
    line(g, light ? "rgba(140,130,130,.4)" : "rgba(210,204,200,.3)", 1.2, `M-1.6 -12Q${-3.4 + w(0)} -15 ${-1.4 + w(1)} -18T${-1.6 + w(2)} -23M1.8 -12Q${0.4 + w(2)} -14.6 ${2.2 + w(3)} -17T${1.8 + w(4)} -20`);
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A reading room as long as a street: high windows, and under them one desk after the other.
          fill(g, pale, "M-240 -40V-122H30V-40Z");
          for (const pane of WINDOWS) fill(g, light ? "#fdfdfb" : "#10131d", pane);
          dusk(g, WINDOWS.join(""), [-104, -44]);
          for (const pane of WINDOWS) line(g, near, 2, pane);
          line(g, near, 1, [-196, -146, -96, -46].map((x) => `M${x + 15} -106V-44M${x} -86H${x + 30}M${x} -66H${x + 30}`).join(""));
          fill(g, near, "M-240 -19H20V-15.4H-240ZM-240 -40H30V-37.6H-240Z");
          for (let x = -226; x < 20; x += 36) fill(g, near, `M${x} -15.4H${x + 3}V2H${x}Z`);
          for (const x of [-208, -172, -136, -100, -64, -28]) fill(g, near, `M${x - 0.8} -19V-27H${x + 0.8}V-19ZM${x - 5} -26Q${x - 4} -31 ${x} -31Q${x + 4} -31 ${x + 5} -26Z`);
        }, [-250, 22]);
        floor(g, "boards");
        // The lamp of all three.
        at(g, 146, BOARD, 0, 1.02, () => readingLamp(g, false, [206, 146, 62]));
      },
      moves: (g, t) => {
        const s = t % 20;
        behind(g, () => {
          // At one of the desks over there somebody puts on the light, and after a while puts it out again.
          const on = momentOf(t, [6, 34], 14, 0.4);
          if (on > 0) { g.globalAlpha = on; if (!light) oval(g, hint(ink.lamp, 0.28), -64, -24, 9, 7); else if (burns) fill(g, hint(ink.lamp, 0.45), "M-68 -26H-60L-55 -19H-73Z"); fill(g, hint(ink.lamp, 0.95), "M-69 -26H-59L-60.6 -24H-67.4Z"); g.globalAlpha = 1; }
        }, [-250, 22]);

        three.forEach((figure, i) => {
          const { who, top, low } = figure;
          const x = SEATS[i];
          const quiet = momentOf(s, [TURNS[i] - 0.4], 2, 0.4);
          const lively = 1 - quiet;
          const [turning] = waypoints([[TURNS[i] + 0.2, 0, 0], [TURNS[i] + 1.3, 1, 0]])(s);
          const shivers = i === 0 ? 0.7 * lively * Math.sin(t * TAU * 8) : 0;
          const rolls = i === 1 ? 0.24 * lively * Math.sin((s / 5) * TAU + 0.6) : 0;
          const peeps = i === 2 ? momentOf(s, [0.2, 8.6, 13], 2.2, 0.5) : 0;
          const reads = Math.sin(s * TAU * 0.35 + i);

          // ── Under the table ──
          const seat = i === 2 ? -8.6 : -16;
          line(g, rim, 3.4, `M${x - 11} ${seat + 2}V-1M${x + 11} ${seat + 2}V-1`); line(g, wood, 1.8, `M${x - 11} ${seat + 2}V-1M${x + 11} ${seat + 2}V-1`);
          inked(g, wood, `M${x - 14} ${seat}H${x + 14}V${seat + 3.4}H${x - 14}Z`, 0.8);
          if (i === 2) {
            // She has nothing on the floor any more, not even her feet. What lies there is only her handbag.
            for (const side of [-1, 1]) {
              const [toe, up] = [x + side * 5.4, 1.4 * peeps];
              pipe(g, stocking, 5, `M${toe} -24V${-13 - up}`, 1.5);
              line(g, stripe, 1.5, `M${toe - 2.4} ${-20.6 - up}h4.8M${toe - 2.4} ${-17.2 - up}h4.8`);
              inked(g, shoe, `M${toe - side * 3.4} ${-8.4 - up}V${-13.6 - up}H${toe + side * 2.4}Q${toe + side * 8.6} ${-13 - up} ${toe + side * 8.4} ${-8.4 - up}Z`, 0.9);
            }
            at(g, x - 30, 0, 0, 1.12, () => {
              line(g, rim, 2.8, "M-5 -11Q0 -20 5 -11"); line(g, wash([120, 92, 66]), 1.4, "M-5 -11Q0 -20 5 -11");
              inked(g, wash([98, 146, 88]), "M-12 0Q-14 -9.6 -8 -11.6H8Q14 -9.6 12 0Z", 0.9);
              fill(g, dark, "M-12.2 -6.4Q0 -10.6 12.2 -6.4Q0 -1.6 -12.2 -6.4Z");
              fill(g, white, "M-9.6 -7.6l1.8 2.4l1.8 -3l1.9 3l1.9 -3.3l1.9 3.3l1.9 -3l1.9 3l1.8 -2.4Q0 -10.6 -9.6 -7.6Z");
              for (const dx of [-3.4, 3.4]) round(g, wash(ink.brass, 1, 0.9), dx, -12, 2, 2, 0, 0.7);
            });
          } else for (const side of [-1, 1]) {
            const wide = i === 1 ? 11 : 5;
            const foot = x + side * wide;
            const knee: Place = [x + side * (i === 1 ? 9.6 : 4.6 - 1.2 * Math.max(0, shivers)) + shivers * side, -13];
            pipe(g, low, 6.4, `M${x + side * 6} -17L${knee}L${foot} -4`);
            inked(g, wash(i ? [92, 72, 60] : [104, 80, 64]), `M${foot - 4.4} .2Q${foot - 5} -5 ${foot} -5.6Q${foot + 5} -5 ${foot + 4.4} .2Z`, 0.8);
          }

          // ── Over it ──
          if (i === 0 && lively > 0.4) { g.globalAlpha = lively; line(g, soft, 0.9, [-1, 1].map((side) => `M${x + side * 24} -62l${side * 2.4} 3l${side * -2.4} 3l${side * 2.4} 3l${side * -2.4} 3`).join("")); g.globalAlpha = 1; }
          at(g, x + shivers, BOARD + (i === 2 ? -3 : 3), rolls, 1, () => {
            const rise = i === 0 ? 2.4 * lively : 0;
            const torso = `M-15 4L-14.4 ${-17 - rise}Q-13.6 ${-25 - rise} -5 ${-27 - rise * 0.6}H5Q13.6 ${-25 - rise} 14.4 ${-17 - rise}L15 4Z`;
            inked(g, top, torso);
            if (i !== 0) { inked(g, who.skin.shade, "M-3 -32H3V-25.6Q0 -23.6 -3 -25.6Z", 0.7); if (i === 1) { inked(g, wash([64, 90, 110]), "M-6 -27.6Q0 -24 6 -27.6L6.4 -24Q0 -20.4 -6.4 -24Z", 0.7); } else inked(g, paper, "M-6 -27.4L0 -22.6L6 -27.4L8 -24L3 -19L0 -22L-3 -19L-8 -24Z", 0.7); }
            if (i === 2) for (const side of [-1, 1]) {
              // Her knees are where otherwise her elbows are.
              inked(g, low, `M${side * 5} 4L${side * 11} -15Q${side * 16.6} -21 ${side * 21} -15Q${side * 23} -8 ${side * 20} 4Z`, 0.9);
            }
            const face: Face = i === 0
              ? { gaze: [0.3 * reads, 0.9], open: 0.86, brows: 1.6, frown: -0.7, smile: -0.5, says: 0.16 + 0.14 * Math.sin(t * 40) * lively, blush: 1.1 }
              : i === 1
                ? { gaze: [0.5 * reads, 0.8], open: 1, brows: 1.2 + 0.8 * Math.abs(rolls) * 4, says: 0.5 * Math.min(1, Math.abs(rolls) * 6), blush: 0.4 }
                : { turn: -0.5 * peeps, gaze: [peeps ? -0.8 * peeps : 0.6 * reads, 0.9], open: 1, brows: 0.6 + 2 * peeps, says: 0.7 * peeps, blush: 0.6 };
            at(g, 0, -38 - (i === 0 ? 0 : 1) + (i === 2 ? 2 * peeps : 0), -rolls * 0.5 + (i === 2 ? -0.1 * peeps : 0), 1.04, () => front(g, who, { ...face, open: (face.open ?? 1) * blinks(t, 4 + i * 5.3) }));
            if (i === 0) {
              // A scarf up to the lower lip, and mittens. The heating is on, by the way.
              inked(g, wash([196, 104, 84]), "M-10.6 -30.4Q0 -24.6 10.6 -30.4Q13 -26 11 -22.6Q0 -17.6 -11 -22.6Q-13 -26 -10.6 -30.4Z", 0.9);
              inked(g, wash([196, 104, 84]), "M5 -21.4L11 -23L13.6 -9L7.4 -7.6Z", 0.9);
              line(g, pick("#f2d9b4", "#bfa684"), 1.5, "M-6.6 -27.4L-7.4 -20.4M0 -26L0 -19M6.6 -27.4L7.4 -20.4M7 -12.4L12.6 -13.8");
            }
            /** How far her or his one hand is away from the book. It lifts the corner of the page and sends it over; the rest the page does alone, for the other corner is out of reach. */
            const lift = smooth((s - TURNS[i] + 0.21) / 0.4) * (1 - smooth((s - TURNS[i] - 0.7) / 0.5));
            at(g, 0, i === 2 ? 2.4 : -3, 0, i === 2 ? 1.18 : 1, () => held(g, figure, turning));
            for (const side of [-1, 1] as const) {
              const rest: Place = i === 2 ? [side * 21, -10] : [side * 18, -13];
              const from: Place = [side * 13.4, -20 - rise];
              const up: Place = [Math.max(10.5, 15.4 * Math.cos(turning * Math.PI)), -27.4];
              // On its way up it passes close by the shoulder, always along the line it is on: that way the elbow stays where it is.
              const [dx, dy] = mix([rest[0] - from[0], rest[1] - from[1]], [from[0] - up[0], from[1] - up[1]], lift);
              const to: Place = side === 1 ? [from[0] + dx * (1 - 2 * lift), from[1] + dy * (1 - 2 * lift)] : rest;
              const [elbow, wrist] = reach({ from, to, half: 11.4, bends: [side, 0.7] });
              pipe(g, top, 6.6, `M${from}L${elbow}L${wrist}`);
              if (i === 0) { inked(g, wash([196, 104, 84]), `M${wrist[0] - 4.4} ${wrist[1] + 3}Q${wrist[0] - 5} ${wrist[1] - 4.6} ${wrist[0]} ${wrist[1] - 5}Q${wrist[0] + 5} ${wrist[1] - 4.6} ${wrist[0] + 4.4} ${wrist[1] + 3}Q${wrist[0]} ${wrist[1] + 5} ${wrist[0] - 4.4} ${wrist[1] + 3}Z`, 0.9); }
              else { round(g, who.skin.skin, wrist[0], wrist[1], 3.5, 3.7, 0, 0.8); if (side < 0 || lift < 0.3) line(g, soft, 0.6, `M${wrist[0] - side * 0.4} ${wrist[1] - 1.4}h${-side * 3}M${wrist[0] - side * 0.4} ${wrist[1] + 0.6}h${-side * 3}`); }
            }
          });
        });

        // The table goes in front of them, and their tea stands on it.
        inked(g, wood, `M12 ${BOARD + 4}H18.6L17.4 .2H13.4ZM207 ${BOARD + 4}H213.6L212.2 .2H208.2Z`);
        inked(g, wash(ink.wood, 0.8, 0.62), `M17 ${BOARD + 3}H209V${BOARD + 8.6}H17Z`, 0.8);
        inked(g, wash([176, 130, 86], 0.94, 0.76), `M4 ${BOARD}H222V${BOARD + 4.4}H4Z`);
        mug(g, 76, wash([186, 200, 200]), t);
      },
    },
  };
};
