import { describe, expect, it } from "vitest";
import { rectangleTransforms } from "./rectangle";

/** Where a piece ends up, read back from its transform. */
const placed = (transform: string) => {
  const [x, y, across, down] = transform.match(/-?[\d.]+/g)!.map(Number);
  return { left: x, top: y, right: x + across, bottom: y + down };
};

describe("the pieces of the selection rectangle", () => {
  it("are the fill and one line along each side", () => {
    const [fill, top, bottom, left, right] = rectangleTransforms({ left: 10, top: 20, right: 110, bottom: 80 }, 600, 2).map(placed);
    expect(fill).toEqual({ left: 10, top: 20, right: 110, bottom: 80 });
    expect(top).toEqual({ ...fill, bottom: 21 });
    expect(bottom).toEqual({ ...fill, top: 79 });
    expect(left).toEqual({ ...fill, right: 11 });
    expect(right).toEqual({ ...fill, left: 109 });
  });

  it("fall on whole device pixels", () => {
    const [fill] = rectangleTransforms({ left: 10.2, top: 20.3, right: 110.6, bottom: 80.8 }, 600, 2).map(placed);
    expect(fill).toEqual({ left: 10, top: 20.5, right: 110.5, bottom: 81 });
  });

  it("end just out of sight when a corner is scrolled far away", () => {
    const [fill] = rectangleTransforms({ left: 10, top: -9000, right: 110, bottom: 300 }, 600, 1).map(placed);
    expect(fill).toEqual({ left: 10, top: -8, right: 110, bottom: 300 });
  });

  it("never vanish: a flat drag is still one pixel tall", () => {
    const [fill] = rectangleTransforms({ left: 10, top: 20, right: 110, bottom: 20 }, 600, 2).map(placed);
    expect(fill).toEqual({ left: 10, top: 20, right: 110, bottom: 21 });
  });
});
