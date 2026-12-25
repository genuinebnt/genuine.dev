/** Where a point of the city falls on the picture: `x` to the right, `up` from the street and `z` away from the eye, all in metres. */
export type Lens = {
  (x: number, up: number, z: number): readonly [x: number, y: number];
  /** How large a metre is, that far away. */
  metre: (z: number) => number;
  /** The height of the picture where streets end. */
  horizon: number;
  /** How far away the street is that is seen at a height of the picture. */
  streetAt: (y: number) => number;
};

/** An eye `high` over the street that looks straight ahead: everything far away meets at `x`, `y`. */
export function lens({ x, y, focus, high }: { x: number; y: number; focus: number; high: number }): Lens {
  const see = (across: number, up: number, z: number) => [x + (focus * across) / z, y - (focus * (up - high)) / z] as const;
  return Object.assign(see, { horizon: y, metre: (z: number) => focus / z, streetAt: (at: number) => (focus * high) / (at - y) });
}
