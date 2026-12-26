import { TAU, type Look, type Pen, type Rgb } from "./look";
import { beforeLowSky, skyInWindow } from "./lowSun";
import { RIGHT } from "./vista";

/** Where the layer behind a picture begins and ends, and over how much it thins out at its two ends. */
const [FROM, THINS] = [-330, 90];

/** Before a low sky it is so much stronger, or it would be lost in it. */
const STANDS_OUT = { pale: 0.09, near: 0.12 };
/** So much of its right end is left before a low sky: where it thinned out altogether, a bright corner would be taken for the sun. */
const STAYS_AT_DUSK = 0.7;
/** A lit window in the light look, when it is dusk. */
const EVENING_WINDOW: Rgb = [255, 207, 116];

/**
 * What lies far behind a quiet picture: one layer in two close tones of one ink, `pale` for what is further and `near` for what is a little
 * nearer. It has no outlines and no hard ends. Squint, and only what happens in front of it is left.
 */
export function farAway(look: Look, { day, night }: { day: Rgb; night: Rgb }) {
  const { light, tone, hour } = look;
  const ink = beforeLowSky(look, light ? day : night);
  const near = tone((light ? 0.2 : 0.17) + STANDS_OUT.near * hour.warm, ink);
  return {
    pale: tone((light ? 0.13 : 0.11) + STANDS_OUT.pale * hour.warm, ink),
    near,
    /** Something small in a colour of its own, such as a paper at a door or, by night, a lit window: `much` of it, from 0 to 1. */
    hint: (own: Rgb, much = 0.4) => tone(light ? much * 0.85 : much, own),
    /** A lit window far away. */
    window: (lamp: Rgb, much = 0.4) => (light ? tone(0.75, EVENING_WINDOW) : tone(much, lamp)),
    /** The low sky in the window of a room, over its glass, between its upper edge and its sill. At any other hour there is none. */
    dusk: (g: Pen, glass: string, edges: readonly [number, number]) => skyInWindow(look, g, glass, edges),
    /** Draws the layer and thins out its ends. It wipes whatever is on this sheet beyond them, so it comes first, in `view` as in `moves`. */
    behind: (g: Pen, draw: () => void, [from, to]: readonly [number, number] = [FROM, RIGHT]) => {
      draw();
      const long = to - from;
      const thin = g.createLinearGradient(from, 0, to, 0);
      const stays = to === RIGHT ? STAYS_AT_DUSK * hour.warm : 0;
      for (const [share, alpha] of [[0, 0], [THINS / 2 / long, 0.4], [THINS / long, 1]] as const) {
        thin.addColorStop(share, `rgba(0,0,0,${alpha})`);
        thin.addColorStop(1 - share, `rgba(0,0,0,${alpha + (1 - alpha) * stays})`);
      }
      g.save();
      g.globalCompositeOperation = "destination-in";
      g.fillStyle = thin;
      g.fillRect(from, -130, long, 140);
      g.restore();
    },
    /** Smoke from a chimney whose top is at x, y: one soft ribbon, `high` tall, that the wind leans to the left. After a minute it is where it began. */
    smoke: (g: Pen, x: number, y: number, t: number, high = 34) => {
      const side = (sign: 1 | -1) =>
        Array.from({ length: 13 }, (_, i) => {
          const up = (sign > 0 ? i : 12 - i) / 12;
          return [x - high * 0.7 * up * up + 3.4 * up * Math.sin(up * 7 - (t / 60) * TAU * 9) + sign * (1.4 + high * 0.13 * up), y - high * up] as const;
        });
      const thins = g.createLinearGradient(0, y, 0, y - high);
      for (const [share, alpha] of [[0, 1], [0.4, 0.7], [1, 0]] as const) thins.addColorStop(share, `rgba(${near.slice(4, -1)},${alpha})`);
      g.fillStyle = thins;
      g.beginPath();
      for (const place of [...side(1), ...side(-1)]) g.lineTo(...place);
      g.fill();
    },
  };
}
