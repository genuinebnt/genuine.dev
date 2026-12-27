import { mix, type Place } from "./people";

/** A soft line that goes from the first of these places to the last and lets itself be drawn by those between them: a back, a tail, a wave. */
export const flowing = (places: readonly Place[]) => {
  const at = ([x, y]: Place) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  return `M${at(places[0])}${places.slice(1, -1).map((place, i) => `Q${at(place)} ${at(i === places.length - 3 ? places[i + 2] : mix(place, places[i + 2], 0.5))}`).join("")}`;
};

/** Something long that gets thinner: the places along its middle, and how thick it is to either side at each of them. */
export const tapered = (middle: readonly Place[], half: (k: number) => number) => {
  const side = (sign: 1 | -1) => middle.map(([x, y], i): Place => {
    const [[ax, ay], [bx, by]] = [middle[Math.max(0, i - 1)], middle[Math.min(middle.length - 1, i + 1)]];
    const [far, thick] = [Math.hypot(bx - ax, by - ay) || 1, sign * half(i / (middle.length - 1))];
    return [x - ((by - ay) / far) * thick, y + ((bx - ax) / far) * thick];
  });
  return `${flowing(side(1))}${flowing(side(-1).reverse()).replace("M", "L")}Z`;
};
