import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Reader } from "./readers";
import { lineByLine, volumes } from "./volumes";

/** The board of the desk, where it begins and ends, where the typewriter stands on it, and where the pile of books is beside it, with whoever sits up there. */
const [BOARD, BEGINS, ENDS, TYPES, CHILD, SEAT] = [-52, 98, 160, 131, 78, -38];
/** Second by second of every twenty: the hand of whoever writes that is nearer to us, and the hand of the reader that wants the next page. */
const above = waypoints([[0.6, 141, -69], [1.8, 158, -60], [8.8, 158, -60], [9.6, 176, -69], [11.9, 176, -69], [12.5, 158, -60], [17.2, 158, -60], [17.7, 147, -73], [18.3, 148, -73], [19.5, 142, -70], [20, 141, -69]]);
const below = waypoints([[0.5, 117, -71], [1.7, 87, -38.6], [6.6, 87, -38.6], [7.6, 106, -53], [8.4, 101, -55], [10.1, 101, -55], [10.4, 107, -58], [11.8, 107, -58], [12.2, 101, -55], [17.4, 101, -55], [18.1, 112, -66], [19.6, 117, -71], [20, 117, -71]]);

/** Follow: this is where the next chapter comes from. Beside the desk, up on a pile of books, somebody waits for it, and reads each page while it is still warm. */
export const stillWarm: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, floor, shine, glass, burns, white, paper, dark, skins, pick, hint, dusk, pale, near, behind } = room;
  const { front, side, hand } = readers(room);
  const { writing, lying } = volumes(room);
  const writer: Reader = { skin: skins.warm, hair: "wild", ink: pick("#c4bdb7", "#a19a95"), glasses: "round" };
  const reader: Reader = { skin: skins.brown, hair: "crop", ink: pick("#3b302f", "#4b4040"), isYoung: true };
  const [shawl, shawlDark] = [wash([150, 104, 120]), wash([126, 84, 102])];
  const [jumper, jumperDark] = [wash([226, 170, 84]), wash([198, 144, 64])];
  const jeans = wash(ink.denim);
  const machine = wash([92, 124, 128], 0.92, 0.76);
  const wood = wash(ink.wood);
  const DOORS = [-214, -164, -64, -14];
  const PANE = "M-120 -30V-88Q-120 -104 -108 -104Q-96 -104 -96 -88V-30Z";

  /** One page, 17 by 22, written on or not, its upper edge at 0, 0. */
  const page = (g: Pen, rows: number) => { inked(g, paper, "M-8.5 0H8.5V22H-8.5Z", 0.8); if (rows > 0) writing(g, -6.4, 4, 12.6, Math.min(6, rows), 3, 31, 1.1); };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A corridor in which somebody is at work behind every door, and a window half-way along it.
          fill(g, pale, "M-250 -3V-122H50V-3Z");
          fill(g, light ? "#fdfdfb" : "#141826", PANE);
          dusk(g, PANE, [-104, -30]);
          line(g, near, 2, `${PANE}M-108 -104V-30M-120 -76H-96M-120 -52H-96`);
          for (const x of DOORS) {
            fill(g, near, `M${x} -6V-82H${x + 34}V-6Z`);
            line(g, light ? "rgba(255,255,255,.6)" : "rgba(12,14,20,.5)", 1.2, `M${x + 5} -76H${x + 29}V-48H${x + 5}ZM${x + 5} -40H${x + 29}V-12H${x + 5}Z`);
            oval(g, pale, x + 30, -43, 1.6);
          }
        }, [-260, 50]);
        floor(g, "boards");
      },
      moves: (g, t) => {
        const s = t % 20;
        behind(g, () => {
          // Light comes from under the doors. One goes dark: somebody has finished. By day one sees only that a door stands open for a while.
          DOORS.forEach((x, i) => {
            const on = i === 1 ? 1 - momentOf(t, [22], 26, 0.8) : i === 3 ? 1 - momentOf(t, [48], 8, 0.8) : 1;
            if (burns && on > 0) { fill(g, hint(ink.lamp, 0.8 * on), `M${x + 1} -6H${x + 33}V-3.6H${x + 1}Z`); fill(g, hint(ink.lamp, 0.2 * on), `M${x + 1} -3.6H${x + 33}L${x + 38} -.6H${x - 4}Z`); }
            if (!burns && i === 1) { const open = momentOf(t, [22], 26, 0.8); if (open > 0) fill(g, hint([255, 255, 255], 0.9), `M${x + 34 - 9 * open} -6V-82H${x + 34}V-6Z`); }
          });
        }, [-260, 50]);

        const [A, B] = [above(s), below(s)];
        const thinks = momentOf(s, [9.2], 2.7, 0.5);
        const types = smooth((s - 2.8) / 0.3) * (1 - smooth((s - 8.6) / 0.3)) + smooth((s - 12.5) / 0.2) * (1 - smooth((s - 17) / 0.2));
        const beat = types * Math.sin(s * 17);
        const typed = smooth((s - 2.8) / 5.8) * 0.5 + smooth((s - 12.5) / 4.6) * 0.5;
        const reads = smooth((s - 1.6) / 0.5) * (1 - smooth((s - 6.5) / 0.4));
        const knocks = momentOf(s, [10.3], 1.5, 0.15) * Math.max(0, Math.sin(s * 12));

        // ── What is behind both: a chair, and the far leg of the table ──
        inked(g, wood, "M203 -28H208L214 -62H210ZM206 -26L212 .2H208L202 -24Z"); inked(g, wood, "M178 -24L175 .2H179L183 -24Z");
        inked(g, wash(ink.wood, 0.8, 0.62), "M176 -28H210V-23.6H176Z", 0.8);

        // ── Whoever writes ──
        /** To hand a page over the whole desk one has to get up a little. */
        const gives = smooth((s - 17.2) / 0.7) + (1 - smooth((s - 0.7) / 0.9));
        const lean = 0.06 * thinks - 0.46 * gives;
        const [hips, chest]: readonly Place[] = [[194 - 5 * gives, -30 - 4 * gives], [186 + 30 * lean, -62 - 3 * gives]];
        pipe(g, wash([104, 100, 116]), 8, `M${hips[0]} ${hips[1] + 1}L174 -28L172 -5`); inked(g, wash([84, 66, 60]), "M177 .2V-4.6Q172 -7 167 -4.4Q161 -3.4 161 .2Z", 0.8);
        const [farElbow, farWrist] = reach({ from: [chest[0] - 1, chest[1] + 8], to: [154 + 2 * types * Math.sin(s * 14 + 1), -60 + 1.4 * types * Math.sin(s * 15 + 2)], half: 18, bends: [0, 1] });
        pipe(g, shawlDark, 6.6, `M${chest[0] - 1} ${chest[1] + 8}L${farElbow}L${mix(farElbow, farWrist, 0.8)}`);
        at(g, farWrist[0], farWrist[1], Math.atan2(farWrist[1] - farElbow[1], farWrist[0] - farElbow[0]), 1, () => { g.scale(1, -1); hand(g, writer.skin); });
        at(g, hips[0], hips[1], Math.atan2(chest[0] - hips[0], hips[1] - chest[1]), 1, () => {
          inked(g, shawl, "M-10 4Q-12 -14 -8 -28Q-5 -34 1 -34Q9 -33 11 -20Q12 -6 9 4Z");
          line(g, soft, 0.9, "M-9 -8Q1 -3 11.4 -9M-9.6 -1Q0 3 10 -1.4");
          line(g, shawlDark, 2, "M-9 -9l-1.4 4M-5 -7l-1 4M-1 -5.6v4M4 -6l.6 4M8 -7.6l1.4 4");
        });
        // A neck, or the head would hang before the bent back by itself.
        const nape: Place = [chest[0] - 5.6 + 1.4 * thinks, chest[1] - 6.6];
        pipe(g, writer.skin.skin, 7.4, `M${chest[0] - 1.6} ${chest[1] - 0.6}L${nape}`);
        pipe(g, shawl, 5, `M${chest[0] - 6.6} ${chest[1] + 1.4}Q${chest[0] - 1} ${chest[1] + 0.6} ${chest[0] + 3.6} ${chest[1] - 3.6}`);
        const startled = momentOf(s, [11.9], 0.5, 0.12);
        at(g, nape[0] - 2, nape[1] - 9 - 1.4 * startled + 0.3 * beat, 0.07 * thinks - 0.1 * (1 - thinks) - 0.1 * gives, 1.08, () => {
          g.scale(-1, 1);
          side(g, writer, { gaze: [0.3, thinks > 0.5 ? -0.9 : 0.5], open: blinks(t, 14), brows: 0.6 + 0.8 * thinks + 1.6 * startled, smile: 0.6 - 0.4 * thinks + 0.8 * gives });
          // A pencil behind the ear, which has been looked for since the morning.
          line(g, rim, 2.8, "M-9 -4L4 -8.4"); line(g, wash([226, 176, 74], 1, 0.9), 1.6, "M-8 -4.3L4 -8.4");
        });

        // ── The desk, with drawers on one side ──
        inked(g, wash(ink.wood, 0.8, 0.62), `M${BEGINS + 5} 0V${BOARD + 4}H${BEGINS + 31}V0Z`, 1);
        for (const y of [-46, -31, -16]) { inked(g, wood, `M${BEGINS + 8} ${y}H${BEGINS + 28}V${y + 12.6}H${BEGINS + 8}Z`, 0.8); round(g, wash(ink.brass, 1, 0.9), BEGINS + 18, y + 6.3, 1.4, 1.4, 0, 0.6); }
        inked(g, wood, `M150 ${BOARD + 4}H155V0H151Z`, 0.9);
        inked(g, wash([176, 130, 86], 0.94, 0.76), `M${BEGINS} ${BOARD}H${ENDS}V${BOARD + 4.6}H${BEGINS}Z`);
        // The lamp over it.
        shine(g, 139, -92, 50, BOARD, { mouth: [-93, 11.6], wide: 30 });
        line(g, rim, 3, `M103 ${BOARD}V-88Q103 -100 114 -100H133`); line(g, wash(ink.brass, 0.95, 0.82), 1.6, `M103 ${BOARD}V-88Q103 -100 114 -100H133`);
        oval(g, glass("#ffffff", "#fff0c4"), 139, -92.4, 2.8); inked(g, wash([196, 92, 76], 0.9, 0.8), "M133 -103H142L151 -93H128Z", 0.9);

        // ── The machine, and the page in it ──
        const shoulder: Place = [chest[0] + 4, chest[1] + 6];
        const [nearElbow, nearWrist] = reach({ from: shoulder, to: [A[0], A[1] + 1.2 * beat], half: 18.6, bends: [0.3, 1] });
        /** Where the page is in that hand: above it, for it is held by its lower corner. It stays below the lamp. */
        const held: { at: Place; turn: number } = {
          at: [nearWrist[0] - 14, nearWrist[1] - 16],
          turn: s > 17 ? -0.12 - 0.1 * smooth((s - 17.8) / 0.6) * (1 - smooth((s - 18.8) / 0.9)) : -0.12,
        };
        // Before the first line and after the last one it stands in the middle.
        const slide = 8.4 * (0.5 - lineByLine(typed * 9 + 0.42));
        const isOut = s < 2.2 || s > 17.6;
        const fresh = smooth((s - 2) / 0.8);
        // It is drawn out of there with one hand, over the roller and on to where that hand carries it.
        if (s >= 17.6 && s <= 18) {
          const free = smooth((s - 17.6) / 0.4);
          const [x, y] = mix([TYPES, BOARD - 38], held.at, free);
          at(g, x, y, held.turn * free, 1 - 0.14 * free, () => page(g, 6));
        }
        at(g, TYPES + slide, BOARD - 17, 0, 1, () => {
          if (!isOut || (s >= 2 && s < 3)) at(g, 0, -4 - 15 * typed - 2 * fresh, 0, 1, () => { g.save(); g.beginPath(); g.rect(-12, -2, 24, 8 + 15 * typed + 2 * fresh); g.clip(); page(g, Math.floor(typed * 6.4)); g.restore(); });
          inked(g, dark, "M-14 -5H14V0H-14Z", 0.8);
          for (const x of [-15.6, 15.6]) round(g, wash(ink.brass, 1, 0.9), x, -2.4, 2, 3, 0, 0.7);
        });
        inked(g, machine, `M${TYPES - 14} ${BOARD}L${TYPES - 12} ${BOARD - 17}H${TYPES + 9}L${TYPES + 21} ${BOARD - 5}V${BOARD}Z`);
        for (let i = 0; i < 3; i++) for (let n = 0; n < 2; n++) round(g, white, TYPES + 11 + i * 3.6 - n, BOARD - 12.6 + i * 3.4 + n + 0.7 * Math.max(0, beat * (i % 2 ? 1 : -1)), 1.5, 1.2, 0, 0.5);
        line(g, soft, 0.9, `M${TYPES - 8} ${BOARD - 12}H${TYPES + 5}M${TYPES - 9} ${BOARD - 8}H${TYPES + 9}`);
        // ── The pile of books, and who sits on it ──
        const eager = smooth((s - 17) / 0.8) + (1 - smooth((s - 1) / 0.4));
        const watches = smooth((s - 7.8) / 0.6) * (1 - smooth((s - 17) / 0.6));
        const kicks = (1 - reads) * (0.5 - 0.4 * eager);
        const sways = 0.004 * Math.sin(s * TAU * 0.5) * kicks;
        at(g, CHILD, 0, sways, 1, () => {
          const pile = [[40, 6.6, ink.oxblood], [36, 5.4, ink.moss], [38, 6.4, ink.ochre], [33, 5, ink.navy], [36, 5, ink.moss], [35, 5.6, ink.plum], [31, 4.6, ink.oxblood]] as const;
          let y = 0;
          pile.forEach(([wide, thick, cloth], i) => { lying(g, -wide / 2 + [0, 1.6, -1.8, 0.8, -0.4, -1, 0.6][i], y, wide, thick, cloth); y -= thick; });
        });
        const [bx, by]: Place = [CHILD + 12 * eager + 3 * watches, SEAT - 3 * eager - 1.4 * eager * Math.abs(Math.sin(s * TAU * 0.5))];
        for (const side of [-1, 1]) {
          const swing = 3.4 * Math.sin(s * TAU * 0.5 + (side > 0 ? Math.PI : 0)) * kicks;
          const foot: Place = [CHILD + 13 - 5 * eager + side * 2 + swing, SEAT + 15 - Math.abs(swing) * 0.3];
          pipe(g, jeans, 7, `M${bx + side * 4} ${by - 3.4}L${CHILD + 13 + side * 2.6} ${SEAT - 2.6 + side}L${foot}`);
          inked(g, wash([206, 96, 84]), `M${foot[0] - 4.6} ${foot[1] + 5}V${foot[1]}Q${foot[0]} ${foot[1] - 3} ${foot[0] + 4} ${foot[1]}Q${foot[0] + 9} ${foot[1] + 1} ${foot[0] + 9} ${foot[1] + 5}Z`, 0.8);
        }
        inked(g, jumper, `M${bx - 12} ${by - 1}Q${bx - 12} ${by - 16} ${bx - 5} ${by - 17.6}H${bx + 5}Q${bx + 12} ${by - 16} ${bx + 12} ${by - 1}Q${bx} ${by + 2} ${bx - 12} ${by - 1}Z`);
        line(g, soft, 0.8, `M${bx - 11.6} ${by - 8}Q${bx} ${by - 5} ${bx + 11.6} ${by - 8}`);
        const eye = Math.sin(s * 3.4) * reads;
        at(g, bx + 1.2 + 1.6 * watches, by - 27.4 + 1.4 * watches, 0.05 * eager + 0.08 * watches, 1, () => front(g, reader, {
          turn: 0.75 * eager + 0.2 * reads + 0.7 * watches, gaze: [0.8 * eager + 0.9 * eye + 0.9 * watches, -0.5 * eager + 0.8 * reads - 0.1 * watches], open: blinks(t, 5.2), brows: 1 + 1.6 * reads, smile: 1.3, says: 0.8 * momentOf(s, [4.6], 1.6, 0.3), blush: 0.7,
        }));
        // The pages he has read lie behind his arm: in front of it they would cut off the hand from him.
        for (let i = 0; i < 3; i++) at(g, BEGINS + 10 + (i % 2) * 1.2, BOARD - i * 0.9, 0, 1, () => inked(g, paper, "M-8 0L-6 -3H9L7.6 0Z", 0.6));
        const arm = (from: Place, to: Place, way: 1 | -1, colour: string) => {
          const [elbow, wrist] = reach({ from, to, half: 12.8, bends: [way * 0.3, 1] });
          pipe(g, colour, 6, `M${from}L${elbow}L${mix(elbow, wrist, 0.78)}`);
          return () => at(g, wrist[0], wrist[1] - 1.8 * knocks * (way > 0 ? 1 : 0), Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]), 0.9, () => { g.scale(1, way > 0 ? 1 : -1); hand(g, reader.skin, way > 0 && s > 10.2 && s < 12 ? 1 : 0); });
        };
        // The one hand is all stretched out for the page, and the other one keeps the balance.
        const other = arm([bx - 9, by - 12], mix(mix([bx - 2, by - 3], [CHILD - 6, -39], reads), [bx - 26, by - 8], eager), -1, jumperDark);
        const wants = arm([bx + 9, by - 13], B, 1, jumper);

        // ── The page on its way over the edge, before the eyes, and onto the others ──
        const flat = s < 10 ? smooth((s - 6.6) / 0.8) : 0;
        const taken = s < 10 ? smooth((s - 0.3) / 0.5) : 0;
        // From the one side of his hand to the other it goes over it, held by its lower edge: before the arm it would leave a hand that is nobody's.
        const across = smooth((s - 0.7) / 0.6);
        const inHand: Place = mix([B[0] + 9 - 18.4 * across, B[1] - 13 - 3.4 * across - 10 * Math.sin(Math.PI * across)], [BEGINS + 10, BOARD - 4.6], flat);
        const [px, py] = mix(held.at, inHand, taken);
        if (s > 18 || s < 7.4) at(g, px, py, mix([held.turn, 0], [0.1 * (1 - flat), 0], taken)[0], 0.86, () => { g.scale(1, 1 - 0.8 * flat); page(g, 6); });
        if (s < 5.6 || s > 19.2) {
          // It is still warm.
          g.globalAlpha = s < 10 ? 1 - smooth((s - 3.4) / 2) : smooth((s - 19.2) / 0.8);
          line(g, pick("rgba(196,128,88,.8)", "rgba(222,168,120,.7)"), 1, [-4, 0, 4].map((dx) => `M${px + dx} ${py - 2.4}q${1.6 * Math.sin(s * TAU * 0.5 + dx)} -2 0 -4t0 -4`).join("")); g.globalAlpha = 1;
        }
        other(); wants();
        if (knocks > 0.4) line(g, soft, 1.1, `M${B[0] + 9} ${BOARD - 10}l3 -2.6M${B[0] + 12} ${BOARD - 5}l4 -1`);
        pipe(g, shawl, 6.8, `M${shoulder}L${nearElbow}L${mix(nearElbow, nearWrist, 0.8)}`);
        at(g, nearWrist[0], nearWrist[1], Math.atan2(nearWrist[1] - nearElbow[1], nearWrist[0] - nearElbow[0]), 1, () => { g.scale(1, -1); hand(g, writer.skin, thinks > 0.5 ? 1 : 0); });
      },
    },
  };
};
