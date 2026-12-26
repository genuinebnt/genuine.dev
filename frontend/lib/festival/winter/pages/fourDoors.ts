import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { blinks } from "../../small";
import { birchWood } from "./birchWood";
import { birdFaces } from "./birdFaces";

const HOUSE = 28;
/** Where the four doors are. */
const DOORS = [[-12.5, -62], [12.5, -62], [-12.5, -36], [12.5, -36]] as const;
/** Every so many seconds another one puts its head to one side, behind which doors those live who do, and who shuts its eyes then. Whoever opens the page sees one do it. */
const [EVERY, CURIOUS, SLEEPER, FROM] = [5, [1, 3, 0], 2, 1.6];

/** Topics: a bird house with four doors, and out of each looks another bird. One puts its head to one side, two turn to it, and the white one shuts its eyes. */
export const fourDoors: MakeOwnPage = (look) => {
  const { light } = look;
  const { wood, drift, cap, warm, pick } = birchWood(look);
  const { glass, shed } = lamplight(look, warm);
  const { blueTit, bullfinch, goldfinch, longTail } = birdFaces(look);
  const birds = [blueTit, bullfinch, longTail, goldfinch];
  const [boards, seam, post] = [pick("#dcbb90", "#8f7760"), pick("#c09a6c", "#6f5b48"), pick("#a08a76", "#77655b")];
  // They have a light on at home.
  const inside = glass("#8d6f57", "#f0b868");

  const house = (g: Pen) => {
    line(g, post, 5, "M0 1 V-20");
    fill(g, boards, "M-26 -21 V-74 L0 -88 L26 -74 V-21 Z");
    line(g, seam, 0.7, "M-26 -49 H26");
    line(g, seam, 2.6, "M-28 -21 H28");
    for (const [x, y] of DOORS) {
      const door = `M${x - 10} ${y} a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0`;
      fill(g, inside, door);
      line(g, seam, 1.2, door);
    }
    cap(g, "M-32 -69.6 C-33 -75 -14 -86 0 -94 C14 -86 33 -75 32 -69.6 C29 -66.6 26 -69 23 -71.4 L0 -84.4 L-23 -71.4 C-26 -69 -29 -66.6 -32 -69.6 Z");
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [[116, 86, 1]], 1);
        drift(g, HOUSE, 34, 7);
        at(g, HOUSE, 0, 0, 1, () => {
          if (!light) haze(g, 0, 0, 44, 4, 0, `rgb(${warm})`, 0.3);
          house(g);
          for (const [x, y] of DOORS) shed(g, x, y, 28, 0.34);
        });
      },
      moves: (g, t) => {
        const second = (t + FROM) % EVERY;
        const who = CURIOUS[Math.floor((t + FROM) / EVERY) % CURIOUS.length];
        const [toX, toY] = DOORS[who];
        birds.forEach((bird, i) => {
          const [x, y] = DOORS[i];
          const late = i === who ? 0 : 0.5 + 0.2 * ((i + 4 - who) % 4);
          const does = smooth((second - late) / 0.6) * (1 - smooth((second - 3.4 - late * 0.6) / 0.6));
          const isAsleep = i === SLEEPER;
          const to = i === who || isAsleep ? [0, isAsleep ? 0.6 * does : 0] as const : [does * Math.sign(toX - x), does * Math.sign(toY - y)] as const;
          const breath = Math.sin((t / 60) * TAU * 14 + i * 2);
          at(g, HOUSE + x + to[0], y + 1.6 + 0.4 * breath, 0.04 * breath + (i === who ? 0.5 * does * (x < 0 ? 1 : -1) : 0), 0.94, () => bird(g, blinks(t, 4 + i * 5) * (isAsleep ? 1 - does : 1), to));
        });
      },
    },
  };
};
