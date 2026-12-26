import type { Place } from "./people";

/** Where the elbow is of an arm that reaches from its shoulder to a hand. Both its halves are `half` long, whichever way it bends, and it bends `to` that side. When the side changes, the arm is seen end on for a moment and is short: that way it does not jump. A hand further away than two halves is out of its reach: somebody has to lean over or step nearer. */
export const elbow = ([sx, sy]: Place, [hx, hy]: Place, half: number, [toX, toY]: Place): Place => {
  const [dx, dy] = [hx - sx, hy - sy];
  const far = Math.hypot(dx, dy) || 1;
  // Only what points away from the line between shoulder and hand bends the arm, and when next to nothing does, the side is about to change.
  const along = (toX * dx + toY * dy) / far ** 2;
  const [awayX, awayY] = [toX - along * dx, toY - along * dy];
  const out = Math.sqrt(Math.max(0, half ** 2 - (far / 2) ** 2)) / Math.max(Math.hypot(awayX, awayY), 0.25);
  return [(sx + hx) / 2 + awayX * out, (sy + hy) / 2 + awayY * out];
};

/** Where the joint is between a shoulder and a hand, or a hip and a foot: the first half is `upper` long and the second one `lower`, and it bends to that `side`. */
export const jointOf = ([ax, ay]: Place, [bx, by]: Place, upper: number, lower: number, side: 1 | -1): Place => {
  const far = Math.max(Math.abs(upper - lower) + 0.01, Math.min(upper + lower - 0.01, Math.hypot(bx - ax, by - ay)));
  const turn = Math.atan2(by - ay, bx - ax) + side * Math.acos((upper ** 2 + far ** 2 - lower ** 2) / (2 * upper * far));
  return [ax + upper * Math.cos(turn), ay + upper * Math.sin(turn)];
};

/** How far a hand gets on its way `to` something with an arm that is `long` in all: all the way there, or as far as the arm goes. */
export const reachOf = ([fromX, fromY]: Place, [toX, toY]: Place, long: number): Place => {
  const gets = Math.min(1, long / (Math.hypot(toX - fromX, toY - fromY) || 1));
  return [fromX + (toX - fromX) * gets, fromY + (toY - fromY) * gets];
};
