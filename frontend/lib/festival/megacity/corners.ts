import type { Box, Pen } from "../look";
import type { SitePage } from "../sitePage";
import type { Town } from "./town";

/** What comes up the side of a card with a number and goes round its corner: on most pages a pipe, and where the numbers have a page of their own, something of that page. */
export function megaCorners({ light, ink, pick, c, box, shine, pens }: Town) {
  const { line, form, draw, disc, plate, at } = pens;
  type Corner = (g: Pen, r: number, index: number) => void;
  const steel = c(ink.steel, 0.94, 0.56);
  /** The way of all of them, `out` from the card's edge and as much longer at both ends. */
  const way = (r: number, out: number, more = 0) => `M${-out} ${r + 24 + more}L${-out} ${r}A${r + out} ${r + out} 0 0 1 ${r} ${-out}L${r + 32 + more} ${-out}`;

  const pipe: Corner = (g, r, i) => {
    const tint = [ink.cyan, ink.red, ink.sign, ink.violet][i % 4];
    draw(g, way(r, 0), 4.4);
    draw(g, way(r, 0), 3.2, c(tint, 0.8, 0.62));
    draw(g, way(r, 0), 0.8, shine([255, 255, 255], light ? 0.55 : 0.24));
    for (const [x, y, wide, high] of [[-3, r + 20, 6, 3], [r + 28, -3, 3, 6]]) plate(g, x, y, wide, high, 0.8, steel, 0.45);
  };
  /** Three cables of the living block that somebody has tied together, and a sparrow that lives on it. */
  const cables: Corner = (g, r, i) => {
    for (const [out, tint, more] of [[-1.5, ink.cyan, 5], [0.1, ink.sign, -2], [1.7, ink.red, 9]] as const) {
      draw(g, way(r, out, more), 1.9);
      draw(g, way(r, out, more), 1.2, c(tint, 0.84, 0.68));
      box(g, -out - 0.9, r + 23.4 + more, 1.8, 2, c(ink.line, 0.9, 0.3));
      box(g, r + 31.4 + more, -out - 0.9, 2, 1.8, c(ink.line, 0.9, 0.3));
    }
    for (const x of [r + 8, r + 25]) box(g, x, -2.9, 1.3, 5.6, c(ink.cloth, 0.96, 0.7));
    box(g, -2.9, r + 12, 5.6, 1.3, c(ink.cloth, 0.96, 0.7));
    at(g, r + 17, -2.8, i % 4 ? -1 : 1, () => {
      draw(g, "M-.7 0L-.6-1.6M.8 0L.6-1.6", 0.4);
      form(g, "M-5.4-2.2L-2.2-4.4C-1.2-6.8 1.4-7.6 3-6.6C4-6 4.2-5 4-4.2C3.8-2.4 2-1.2-.2-1.2C-1.6-1.2-2.4-1.8-2.8-2.4Z", c(ink.rust, 0.72, 0.6), 0.4);
      form(g, "M3.9-5.6L5.7-5L3.9-4.5Z", c(ink.sign, 0.94, 0.86), 0.25);
      form(g, "M-1.8-2.8C-.8-4.2.8-4.2 1.8-3.2C.8-2-.8-1.8-1.8-2.8Z", c(ink.line, 0.66, 0.36), 0.25);
      disc(g, 2.6, -5.6, 0.42, light ? "rgb(24,28,40)" : "#fff", 0);
    });
  };
  /** The end of a roof in the old town, with a bell for the wind under the corner that curls up. */
  const eave: Corner = (g, r) => {
    const end = r + 36;
    draw(g, `M-6.6-5L-6.6 ${r - 2}`, 0.5);
    form(g, `M-9.4 ${r + 4}C-9-.4-4.2-.4-3.8 ${r + 4}Z`, c(ink.sign, 0.84, 0.72), 0.45);
    draw(g, `M-6.6 ${r + 4}L-6.6 ${r + 8}`, 0.4);
    form(g, `M-8 ${r + 8}L-5.2 ${r + 8}L-5.6 ${r + 15}L-7.6 ${r + 15}Z`, c(ink.red, 0.9, 0.78), 0.35);
    form(g, `M-10.4-8.6C-6-3.4 0-3.6 ${r}-4.4L${end}-4.4L${end} 0L${r - 4} 0C0 .2-8.4-.6-10.4-8.6Z`, c(ink.green, 0.62, 0.44), 0.55);
    // Its tiles, each over the one before.
    for (let x = 3; x < end - 2; x += 5.4) draw(g, `M${x}-3.8Q${x + 2.2}-2 ${x}-.2`, 0.5, shine(ink.line, pick(0.5, 0.7)));
    draw(g, `M-8.6-6.6C-5-4 0-4 ${r}-4.8L${end}-4.8`, 1.3, c(ink.rust, 0.86, 0.66));
    for (let x = 5.7; x < end; x += 5.4) disc(g, x, 0.6, 1.5, c(ink.sign, 0.92, 0.78), 0.35);
  };
  /** An anchor chain that has gone round the corner twice as long as the card has been here. */
  const chain: Corner = (g, r) => {
    const rust = c(ink.rust, 0.86, 0.7);
    const [down, bend] = [18, (r * Math.PI) / 2];
    const whole = down + bend + 28;
    const pitch = 6.2;
    for (let i = 0; i * pitch <= whole; i++) {
      const s = i * pitch;
      const a = Math.min(1, Math.max(0, (s - down) / bend)) * (Math.PI / 2);
      const x = s < down ? 0 : r - Math.cos(a) * r + Math.max(0, s - down - bend);
      const y = s < down ? r + down - s : r - Math.sin(a) * r;
      at(g, x, y, 1, () => {
        // Every other link is seen from its edge.
        if (i % 2) return plate(g, -4.2, -0.9, 8.4, 1.8, 0.9, rust, 0.45);
        for (const [width, colour] of [[2.5, line], [1.5, rust]] as const) {
          g.strokeStyle = colour;
          g.lineWidth = width;
          g.beginPath();
          g.ellipse(0, 0, 3.9, 2.3, 0, 0, Math.PI * 2);
          g.stroke();
        }
      }, a - Math.PI / 2);
    }
  };
  const corners: Partial<Record<SitePage, Corner>> = { articles: cables, wiki: eave, discover: chain };
  return (g: Pen, { r }: Pick<Box, "r">, index: number, page: SitePage) => (corners[page] ?? pipe)(g, r, index);
}
