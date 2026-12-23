import type { Pen } from "./look";

export type Sprite = { image: HTMLCanvasElement; half: number };

/**
 * A small drawing kept as an image, for what is drawn again and again in every frame: copying an image costs a fraction of an arc or
 * a gradient. `half` is how far it reaches from its middle, which `draw` has at 0, 0; `sharpness` is how many pixels one unit gets.
 */
export function spriteOf(half: number, sharpness: number, draw: (g: Pen) => void): Sprite {
  const image = document.createElement("canvas");
  image.width = image.height = Math.ceil(half * 2 * sharpness);
  const pen = image.getContext("2d")!;
  pen.scale(sharpness, sharpness);
  pen.translate(half, half);
  draw(pen);
  return { image, half };
}

/** Puts a sprite's middle at x, y, `size` times as large as it was drawn. */
export function putSprite(g: Pen, { image, half }: Sprite, x: number, y: number, size = 1) {
  const reach = half * size;
  g.drawImage(image, x - reach, y - reach, reach * 2, reach * 2);
}
