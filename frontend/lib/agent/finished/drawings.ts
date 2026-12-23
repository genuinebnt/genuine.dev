import { DRAWING } from "./kinds";
import type { Finished, Place } from "./read";

/** A drawing a change would put in the post, with what it replaces. `was` is empty where no drawing stands yet. */
export type Redrawn = { was: string; now: string };

type Around = { from: number; to: number; places: Place[] };

/** The places of one change joined where they stand in the same block, in the order they stand. */
function joined(places: Place[]): Around[] {
  const groups: Around[] = [];
  for (const place of [...places].filter((each) => each.part === "body").sort((a, b) => a.from - b.from)) {
    const [from, to] = place.block ?? [place.from, place.to];
    const last = groups.at(-1);
    if (last && from < last.to) {
      last.to = Math.max(last.to, to);
      last.places.push(place);
    } else {
      groups.push({ from, to, places: [place] });
    }
  }
  return groups;
}

/** The drawings that `finished`, a post with one change in it, has and the saved post does not, each with what it replaces. */
export function redrawn({ body, places }: Pick<Finished, "body" | "places">): Redrawn[] {
  return joined(places)
    .map(({ from, to, places: here }) => {
      let was = "";
      let at = from;
      for (const place of here) {
        was += body.slice(at, place.from) + place.was;
        at = place.to;
      }
      const stood = (was + body.slice(at, to)).trim();
      return { was: DRAWING.test(stood) ? stood : "", now: body.slice(from, to).trim() };
    })
    .filter(({ now }) => DRAWING.test(now));
}
