import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { seeded, type Look, type Pen } from "../look";
import { arcadeIcon } from "./icon";
import { CELL, ROOM_FOR_BUSH, art, cell, dithered, sprite, type Sprite } from "./pixels";

/** The island in the air, in cells: its left end, its top and how wide it is. */
const ISLE = { x: 462, y: 45, w: 26 };
/** The hidden block's lower left corner, in cells. */
const BLOCK = { x: 529, y: 74 };

/** On an island of its own a house is put together, block by block. Under another island a block is there that cannot be seen. */
export const arcadeAlive = (look: Look): Alive => {
  const { light, isLit } = look;
  const drawn = art(look);
  const { ink } = drawn;
  const inCells = (g: Pen, draw: () => void) => {
    g.save();
    g.scale(CELL, CELL);
    draw();
    g.restore();
  };
  const box = (g: Pen, x: number, y: number, w: number, h: number, body: string, lit: string, dark: string) => {
    cell(g, x, y, w, h, ink.edge);
    cell(g, x + 1, y + 1, w - 2, h - 2, body);
    cell(g, x + 1, y + 1, w - 2, 1, lit);
    cell(g, x + 1, y + h - 2, w - 2, 1, dark);
  };
  /** A window of the house, and the light it throws on the wall round it. */
  const pane = (g: Pen, x: number, y: number) => {
    const isOn = isLit(x);
    if (isOn && light) for (let dy = -4; dy <= 5; dy++) for (let dx = -4; dx <= 4; dx++) if (dithered(x + dx, y + dy, 0.62 - Math.hypot(dx, dy - 0.5) / 6.4)) cell(g, x + dx, y + dy, 1, 1, ink.goldLit);
    cell(g, x - 1, y - 1, 3, 4, ink.edge);
    cell(g, x, y, 1, 2, isOn ? (light ? "#ffe27a" : ink.goldLit) : light ? ink.waterLit : ink.stoneDark);
  };

  const house: Alive["tale"]["draw"] = (g, chapter) =>
    inCells(g, () => {
      drawn.island(g, ISLE.x, ISLE.y, ISLE.w, seeded(5));
      const [x, foot] = [ISLE.x + 6, ISLE.y];
      // The walls: three blocks to a row, three rows, one row a week. The door and the windows come after.
      const rows = Math.min(3, chapter);
      if (chapter > 5) box(g, x + 11, foot - 21, 4, 8, ink.stone, ink.stoneLit, ink.stoneDark);
      for (let r = 0; r < rows; r++) for (let i = 0; i < 3; i++) box(g, x + i * 5, foot - 5 * (r + 1), 6, 6, ink.wood, ink.woodLit, ink.woodDark);
      if (rows < 3) for (let i = 0; i < 3 - rows; i++) box(g, x + 17, foot - 4 * (i + 1), 4, 5, ink.wood, ink.woodLit, ink.woodDark);
      if (chapter > 3) {
        cell(g, x + 6, foot - 7, 4, 7, ink.edge);
        cell(g, x + 7, foot - 6, 2, 6, ink.roseDark);
        cell(g, x + 8, foot - 3, 1, 1, ink.goldLit);
      }
      if (chapter > 4) {
        for (let j = 0; j < 6; j++) {
          const inset = j * 1.5;
          cell(g, x - 2 + Math.floor(inset), foot - 15 - j, 20 - 2 * Math.floor(inset), 1, j === 5 ? ink.edge : j % 2 ? ink.rose : ink.roseDark);
        }
        cell(g, x - 3, foot - 14, 22, 1, ink.edge);
      }
      if (chapter > 6)
        for (const at of [x + 3, x + 12]) pane(g, at, foot - 11);
      if (chapter > 7) {
        for (const at of [ISLE.x + 1, ISLE.x + 3, ISLE.x + 22, ISLE.x + 24]) cell(g, at, foot - 3, 1, 3, ink.white);
        cell(g, ISLE.x, foot - 2, 5, 1, ink.white);
        cell(g, ISLE.x + 21, foot - 2, 5, 1, ink.white);
      }
      if (chapter > 8) {
        sprite(g, drawn.flower(ink.rose), ISLE.x + 1, foot - 1);
        sprite(g, drawn.flower(ink.gold), ISLE.x + 22, foot - 1);
      }
      if (chapter > 9) {
        cell(g, x + 1, foot - 29, 1, 10, light ? ink.edge : ink.stoneLit);
        for (const [i, w] of [5, 6, 5].entries()) cell(g, x + 2, foot - 29 + i, w, 1, i === 1 ? ink.goldLit : ink.scarf);
      }
      // Somebody has moved in: smoke, in whole cells.
      if (chapter > 10) for (const [dx, dy, s] of [[12, -24, 2], [14, -27, 3], [13, -31, 2]]) cell(g, x + dx, foot + dy, s, s, ink.cloud);
    });

  const { o, f, F, w, s, S, e } = drawn.fox.stands.inks;
  const cub: Sprite = {
    inks: { o, f, F, w, s, S, e },
    rows: ["..oo..oo..", ".ofoooofo.", ".offfffFo.", "oFeffffeFo", "owwffffwwo", ".owwoowwo.", "..osSsSo..", "..offwwfo.", "..offwwfo.", "...oo.oo.."],
  };
  const block: Alive["secret"]["draw"] = (g, found) =>
    inCells(g, () => {
      const { x, y } = BLOCK;
      if (!found) {
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [11, 0], [10, 0], [11, 1], [0, 11], [1, 11], [0, 10], [11, 11], [10, 11], [11, 10], [5, 0], [6, 0], [5, 11], [6, 11], [0, 5], [0, 6], [11, 5], [11, 6]]) cell(g, x + dx, y - 12 + dy, 1, 1, ink.ghost);
        return;
      }
      sprite(g, drawn.gemBlock, x, y);
      if (found === 1) sprite(g, { inks: { r: ink.rose, l: ink.roseLit, o: ink.edge }, rows: [".oo.oo.", "olrorro", "orrrrro", ".orrro.", "..oro..", "...o..."] }, x + 3, y - 14);
      else sprite(g, cub, x + 1, y - 12);
    });

  return {
    icon: arcadeIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 254, y: h - 23, size: 0.9 } : { x: w - (w > ROOM_FOR_BUSH ? 708 : 606), y: h - 45, size: 1.35 }),
      board: (g) =>
        inCells(g, () => {
          cell(g, -1, -9, 3, 9, ink.edge);
          cell(g, 0, -9, 1, 9, ink.wood);
          box(g, -9, -23, 19, 15, ink.wood, ink.woodLit, ink.woodDark);
          cell(g, -7, -21, 15, 11, light ? "#fff3dc" : "#f0e0c4");
        }),
      face: { x: 1, up: 31, size: 1, ink: "#4a2f2c" },
    },
    tale: { chapters: 12, draw: house },
    lamps: leftOut("A soft glow has no place among whole cells: the house's windows, the sun and the fireflies are drawn in cells."),
    secret: { spot: { x: BLOCK.x * CELL - 2, y: (BLOCK.y - 14) * CELL, w: 28, h: 30 }, draw: block },
  };
};
