import type { Drawing, Part } from "./costume";
import type { Pen } from "./look";
import { at } from "./pen";

/** What is wrong on a page that shows an error (`data-lost` on its card, which the gateway's own page has too). */
export const FAULTS = ["missing", "broken", "closed", "busy", "offline", "unavailable", "maintenance"] as const;
export type Fault = (typeof FAULTS)[number];

/** The card of an error page: a phone's is narrow, with the words at its top. */
export type FaultCard = { w: number; h: number; phone: boolean };
export type Sign = {
  /** Where its foot is on the card, and its size. */
  stand: (card: FaultCard) => { x: number; y: number; size: number };
  /** The board itself, its foot at 0, 0. */
  board: (g: Pen) => void;
  /** Where on the board the picture goes: its middle, over the foot, and how large it is there. */
  face: { x?: number; up: number; size?: number; ink: string };
};

/** Pictures 16 by 16 round 0, 0, all lines. */
const PICTURES: Record<Exclude<Fault, "missing">, string> = {
  // A cog with a crack through it.
  broken:
    "M-1.6-7.4L1.6-7.4L2-5.4A5.8 5.8 0 0 1 3.9-4.3L5.8-5L7.4-2.3L5.9-.9A5.8 5.8 0 0 1 5.9 1L7.4 2.3L5.8 5L3.9 4.3A5.8 5.8 0 0 1 2 5.4L1.6 7.4L-1.6 7.4L-2 5.4A5.8 5.8 0 0 1-3.9 4.3L-5.8 5L-7.4 2.3L-5.9 1A5.8 5.8 0 0 1-5.9-.9L-7.4-2.3L-5.8-5L-3.9-4.3A5.8 5.8 0 0 1-2-5.4ZM1.4-5.2L-1.2-1.4L1.3 .8L-.8 5.2",
  // A padlock.
  closed: "M-5-.8L5-.8L5 6.6L-5 6.6ZM-3.2-.8L-3.2-3.4A3.2 3.2 0 0 1 3.2-3.4L3.2-.8M0 2L0 4",
  // An hourglass.
  busy: "M-5-7.4L5-7.4M-5 7.4L5 7.4M-3.8-7.4L-3.8-5.2C-3.8-2.6-.8-1.6-.8 0C-.8 1.6-3.8 2.6-3.8 5.2L-3.8 7.4M3.8-7.4L3.8-5.2C3.8-2.6 .8-1.6 .8 0C.8 1.6 3.8 2.6 3.8 5.2L3.8 7.4M-1.6 5L1.6 5",
  // A plug pulled out of its socket.
  offline: "M-8 5C-6 7-4 6-3.6 3.6M-5.4 1.8L-1.8 5.4L.4 3.2A2.6 2.6 0 0 0-3.2-.4ZM-1.8-.2L-.4-1.6M.2 1.8L1.6 .4M3.6-6.8L6.8-3.6L4.8-1.6A2.3 2.3 0 0 1 1.6-4.8ZM5.2-5.2L8-8",
  // A cup that is being drunk: back in a moment.
  unavailable: "M-6-1L4-1L4 3.4A3.4 3.4 0 0 1 .6 6.8L-2.6 6.8A3.4 3.4 0 0 1-6 3.4ZM4 .4L5.2 .4A2 2 0 0 1 5.2 4.4L4 4.4M-3.4-3.4C-4.6-4.8-2.2-5.6-3.4-7.2M.8-3.4C-.4-4.8 2-5.6 .8-7.2",
  // A spanner.
  maintenance: "M7.2-4.6L4.6-2L2-2.6L1.4-5.2L4-7.8A4.7 4.7 0 0 0-1.6-1.8L-7 3.6A1.9 1.9 0 0 0-3.6 7L1.8 1.6A4.7 4.7 0 0 0 7.2-4.6Z",
};
/** Nearer to the card's left side than this the board would be cut. */
const FROM_EDGE = 44;
export const isFault = (value: string | undefined): value is Fault => (FAULTS as readonly (string | undefined)[]).includes(value);

/** The scene of a page that came to nothing, with the theme's sign in front of it that says what is wrong. A page that is not there needs none: that is what the scene is about. */
export function withSign(scene: Drawing | null, { box, element }: Part, { stand, board, face }: Sign): Drawing | null {
  const fault = element.dataset.lost;
  if (!isFault(fault) || fault === "missing") return scene;
  const { w, h } = box;
  const phone = w < 600;
  const { x, y, size } = stand({ w, h, phone });
  /** Themes measure from the right, where their scene is; a narrow card may end before that. */
  const foot = Math.max(x, FROM_EDGE);
  return {
    ...scene,
    area: scene?.area ?? { x: 0, y: 0, w, h },
    still: (g) => {
      scene?.still?.(g);
      at(g, foot, y, 0, size, () => {
        board(g);
        at(g, face.x ?? 0, -face.up, 0, face.size ?? 1, () => {
          g.strokeStyle = face.ink;
          g.lineWidth = 1.35;
          g.lineCap = g.lineJoin = "round";
          g.stroke(new Path2D(PICTURES[fault]));
        });
      });
    },
  };
}
