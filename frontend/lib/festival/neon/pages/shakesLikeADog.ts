import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { stillAwake } from "./stillAwake";

/** The window on the thirtieth floor: its opening, the sill in front of it, and how far to the left that goes. */
const WINDOW = { left: 92, right: 138, top: -88, sill: -27, board: 24 };
/** Where the supper is put down, and where the carrier lands. */
const [BOWL, LANDS]: readonly Place[] = [[104, WINDOW.sill], [60, WINDOW.sill - 13]];
/** Whoever lives there, standing behind the sill in pyjamas: where, how large, and how long half an arm is. */
const [HOST, SIZE, HALF_ARM] = [114, 1.04, 12.4];
/** Three times a minute, and at the first second it is just shaking itself. */
const ROUND = 20;
const [SHAKEN, LANDED, RUBS, DRY, FLIES, BACK, SETS_DOWN, SHAKES] = [2.2, 3, 3.4, 8.2, 9.6, 13.4, 16.2, 18];
/** Its way: from the sill down to the left, and with the next bowl from there to the window and back a little. */
const WAY = waypoints([[1.9, LANDS[0], LANDS[1] - 9], [LANDED, LANDS[0], LANDS[1]], [FLIES, LANDS[0], LANDS[1]], [10.4, LANDS[0] - 6, LANDS[1] - 12], [12.8, -236, -26], [BACK, -236, -26], [SETS_DOWN - 0.4, BOWL[0] - 5, BOWL[1] - 26], [SETS_DOWN + 0.2, BOWL[0] - 5, BOWL[1] - 26], [17.6, LANDS[0], LANDS[1] - 9]]);

/** Follow: supper comes by air, and in the rain. What brings it shakes itself first, and is rubbed dry before it goes for the next. */
export const shakesLikeADog: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, pick, wash, rim, shell, steelDark, screen, plate, rain, spill, glass, burns, pale, near, farSign, hint, window: farLamp, behind, skins, head, TAU } = kit;
  const [shirt, stripe] = [wash(ink.violet, 0.5, 0.7), wash(ink.violet, 0.9, 0.46)];
  const [box, boxDark] = [wash(ink.amber, 0.7, 0.72), wash(ink.amber, 1, 0.5)];
  const drop = light ? tone(0.6, [84, 124, 198]) : tone(0.72, [190, 214, 255]);
  const host: Head = { skin: skins.tan, hair: "perm", ink: pick("#4a3034", "#6a4a4c"), glasses: pick("#7a4a2c", "#8c5c3c") };
  const { left, right, top, sill, board } = WINDOW;
  const opening = `M${left} ${sill}V${top}H${right}V${sill}Z`;

  /** The house on the other side: small windows, small sills, all of them alike. */
  const opposite = (seen: (row: number, place: number) => boolean, draw: (x: number, y: number) => void) => {
    for (let row = 0; row < 4; row++) for (let place = 0; place < 7; place++) if (seen(row, place)) draw(-226 + place * 25, -76 + row * 20);
  };
  const bowl = (g: Pen, [x, y]: Place) => at(g, x, y, 0, 1, () => {
    line(g, pick("#e0b45e", "#d6b06a"), 1.6, "M-4 -8.4q2 -2.6 4 0t4 0");
    line(g, wash(ink.pink, 1, 0.8), 1.2, "M3 -8L11 -14.4M5 -8L12.4 -12.6");
    plate(g, wash(ink.pink, 0.8, 0.76), "M-9 -8H9C8.4 -2.4 5.4 0 3.4 0H-3.4C-5.4 0 -8.4 -2.4 -9 -8Z", 0.9);
    line(g, shell, 1.1, "M-8 -5.6H8");
  });
  /** The carrier, 58 wide: a box with a nose, two eyes behind a pane, and on each side an arm with a rotor. `flaps` lets those hang like ears. */
  const carrier = (g: Pen, { spins, flaps, leans, open, enjoys }: { spins: readonly [number, number]; flaps: number; leans: number; open: number; enjoys: number }, turning: number) => at(g, 0, 0, leans, 1, () => {
    for (const side of [-1, 1]) line(g, steelDark, 1.8, `M${side * 9} 7L${side * 11.4} 12.6h${side * 5}M${side * 11.4} 12.6h${side * -4}`);
    for (const [i, side] of [-1, 1].entries()) at(g, side * 14, -7, side * 0.34 * flaps, 1, () => {
      line(g, rim, 4.6, `M0 0L${side * 11} -3.6`);
      line(g, shell, 3.2, `M0 0L${side * 11} -3.6`);
      plate(g, steelDark, `M${side * 11 - 2.4} -2V-9h4.8V-2Z`, 0.7);
      // While it turns one sees a pane, and when it stands, two blades.
      const on = spins[i];
      const wide = 11.6 * (0.3 + 0.7 * Math.abs(Math.cos(turning)));
      if (on > 0.02) { g.save(); g.globalAlpha *= 0.5 * on; oval(g, wash(ink.cyan, 0.5, 0.6), side * 11, -10.4, 12.6, 1.9); g.restore(); }
      line(g, steelDark, 1.6, `M${side * 11 - wide * on - 11.6 * (1 - on)} -10.4H${side * 11 + wide * on + 11.6 * (1 - on)}`);
      oval(g, rim, side * 11, -10.6, 1.8);
    });
    plate(g, box, "M-17 -6C-17 -16 -10 -18 0 -18C10 -18 17 -16 17 -6C17 5 11 9 0 9C-11 9 -17 5 -17 -6Z", 1.1);
    fill(g, boxDark, "M-15.6 1.6Q0 7 15.6 1.6C13.4 7 8 8.4 0 8.4S-13.4 7 -15.6 1.6Z");
    plate(g, screen, "M-11.6 -5.4C-11.6 -13 -8 -13.4 0 -13.4C8 -13.4 11.6 -13 11.6 -5.4C11.6 -1 8 -.4 0 -.4C-8 -.4 -11.6 -1 -11.6 -5.4Z", 0.7);
    const eye = light ? "#a8ecf6" : wash(ink.cyan, 1, 1);
    for (const x of [-4.6, 4.6]) {
      if (enjoys > 0.5) line(g, eye, 1.7, `M${x - 2.4} -6.4q2.4 -2.8 4.8 0`);
      else oval(g, eye, x, -7, 2.1, Math.max(0.5, 2.7 * open));
    }
    // It has a nose, or it would not be so wet.
    oval(g, rim, 0, 1, 2.6, 1.9);
  });

  /** What one sees of whoever lives there from the sill upwards, and the head on it, which stays upright when all the rest `leans` out. */
  const inPyjamas = (g: Pen, leans: number, face: () => void) => {
    plate(g, shirt, "M-11.4 6C-13 -12 -12 -24 -7 -28.6Q0 -31.6 7 -28.6C12 -24 13 -12 11.4 6Z", 0.9);
    line(g, stripe, 1.4, "M-7.4 -27.6Q-8.6 -12 -7.8 6M-2.6 -29V6M2.6 -29V6M7.4 -27.6Q8.6 -12 7.8 6");
    fill(g, shell, "M-5 -30.6L0 -22.6L5 -30.6Q0 -32 -5 -30.6Z");
    at(g, 0, -30.4, -leans, 1, face);
  };
  /** One arm of it, in the same stripes, and its hand. */
  const sleeve = (g: Pen, from: Place, hand: Place, bends: Place) => {
    const bent = elbow(from, hand, HALF_ARM, bends);
    const cuff = mix(hand, bent, 0.24);
    for (const [colour, wide] of [[rim, 7.8], [shirt, 6.4]] as const) line(g, colour, wide, `M${from}L${bent}L${cuff}`);
    for (const [a, b] of [[from, bent], [bent, cuff]] as const) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [(-(b[1] - a[1]) / long) * 2.7, ((b[0] - a[0]) / long) * 2.7];
      for (const k of [0.25, 0.55, 0.85]) { const [mx, my] = mix(a, b, k); line(g, stripe, 1.3, `M${mx - nx} ${my - ny}L${mx + nx} ${my + ny}`); }
    }
    oval(g, host.skin.skin, ...hand, 3, 2.8);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-240 0V-86H-50V0Z");
          opposite(() => true, (x, y) => { fill(g, near, `M${x} ${y}h9v11h-9Z`); fill(g, near, `M${x - 2} ${y + 12}h13v1.6h-13Z`); });
          farSign(g, ink.pink, "M-57 -80V-42M-52.6 -80V-42");
          farSign(g, ink.cyan, "M-60 -34a5.4 5.4 0 1 0 10.8 0a5.4 5.4 0 1 0 -10.8 0");
          farSign(g, ink.amber, "M-152 -84h16q-1.6 7 -8 7t-8 -7ZM-146.6 -87q-2 -2 0 -4M-141.4 -87q-2 -2 0 -4");
        });
        // The wall one is so high up on; it goes on where one does not look.
        const wall = g.createLinearGradient(78, 0, 230, 0);
        for (const [share, much] of [[0, 1], [0.44, 1], [1, 0]] as const) wall.addColorStop(share, `rgba(${light ? "226,226,236" : "27,28,40"},${much})`);
        fill(g, wall, "M78 1V-95H230V1Z");
        line(g, near, 1.1, "M84 -14h13M108 -7h13M160 -14h13M178 -36h13M166 -60h13M154 -78h13M188 -20h13");
        fill(g, glass(tone(0.16, ink.amber), "#f4cf92"), opening);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // Over there somebody opens a window as well, and shuts it again.
          const open = 0.5 - 0.5 * often(2, 0.6);
          opposite((row, place) => row === 1 && place === 5, (x, y) => {
            fill(g, burns ? farLamp(ink.lamp, 0.5) : hint(ink.amber, 0.3), `M${x} ${y}h9v11h-9Z`);
            fill(g, near, `M${x} ${y}h${4.5 - 3.4 * open}v11h${-4.5 + 3.4 * open}ZM${x + 9} ${y}h${-4.5 + 3.4 * open}v11h${4.5 - 3.4 * open}Z`);
          });
        });
        rain(g, t, 18, 15, [-160, 84], () => 4);

        spill(g, (left + right) / 2, -54, 50);
        const shakes = Math.max(smooth((s - SHAKES) / 0.3), 1 - smooth((s - SHAKEN + 0.4) / 0.4));
        const rubbed = smooth((s - RUBS) / 0.5) * (1 - smooth((s - DRY) / 0.5));
        const [x, y] = WAY(s);
        const spin = (stops: number) => 1 - smooth((s - stops) / 0.9) * (1 - smooth((s - DRY - 0.3) / 0.8));
        const wobble = Math.sin(s * TAU * 3.2);
        const flies = (WAY(s + 0.1)[0] - WAY(s - 0.1)[0]) / 0.2;
        /** It rocks a little in the air, but not on the sill, and not while it puts something down. */
        const hovers = (1 - smooth((s - LANDED + 0.6) / 0.6) * (1 - smooth((s - FLIES) / 0.8))) * (1 - momentOf(s, [SETS_DOWN - 0.4], 0.9, 0.5));
        const itself = () => at(g, x + 1.4 * wobble * shakes, y + 1.4 * often(26) * hovers, 0, 1, () => {
          // Between its feet, the next supper.
          if (s > BACK && s < SETS_DOWN) bowl(g, [5, 26]);
          carrier(g, { spins: [spin(4.4), spin(5.6)], flaps: 0.9 * wobble * shakes + 0.5 * rubbed, leans: 0.24 * wobble * shakes + 0.16 * rubbed + 0.05 * Math.sin(s * 7.4) * rubbed + Math.max(-0.2, Math.min(0.2, flies / 420)), open: blinks(t, 14.6) * (1 - 0.7 * shakes), enjoys: rubbed }, s * 40);
        });

        // Everything it has flown through goes into the air, on both sides.
        if (shakes > 0.02) for (let i = 0; i < 26; i++) {
          const p = (s * 1.9 + i * 0.317) % 1;
          const side = i % 2 ? 1 : -1;
          const a = 0.25 - 1.2 * (((i * 7) % 13) / 13);
          const far = 19 + 40 * p;
          g.save();
          g.globalAlpha = shakes * smooth(p / 0.12) * (1 - smooth((p - 0.7) / 0.3));
          oval(g, drop, x + side * far * Math.cos(a), y - 4 + far * Math.sin(a) + 26 * p * p, 1.7 - 0.6 * p, 2.1 - 0.6 * p);
          g.restore();
        }

        /** How far whoever lives there has gone back into the room, once with the wet towel and once with the supper. */
        const inside = smooth((s - 8.7) / 0.9) * (1 - smooth((s - 10.2) / 0.8)) + smooth((s - 11.6) / 0.9) * (1 - smooth((s - 17) / 0.9));
        const hasTowel = s < 9.9 || s >= 14;
        const takes = smooth((s - 11) / 0.4) * (s < 14 ? 1 : 0);
        const lifts = takes * smooth((s - 11.4) / 0.4);
        const stands = HOST + 58 * inside;
        const bowlPlace: Place = [BOWL[0] + (takes > 0.99 ? stands - HOST : 0), BOWL[1] - 7 * lifts];
        const isThere = s < 13 || s >= SETS_DOWN;
        /** The towel is held up against the drops, and then it does its work. */
        const shield: Place = [92 + 0.6 * wobble * shakes, -50 + 0.8 * wobble * shakes];
        const rub: Place = [77 + 3.4 * Math.sin(s * 7.4), -57 + 2 * Math.sin(s * 14.8)];
        const leans = -0.28 * rubbed - 0.06 * shakes - 0.1 * takes * (1 - lifts);
        /** A place in the picture, as somebody counts it who stands there and leans. */
        const own = ([px, py]: Place): Place => {
          const [dx, dy] = [(px - stands) / SIZE, (py - sill) / SIZE];
          return [dx * Math.cos(leans) + dy * Math.sin(leans), dy * Math.cos(leans) - dx * Math.sin(leans)];
        };
        const towelAt: Place = mix([shield[0] + stands - HOST, shield[1]], rub, rubbed);
        const reaches = hasTowel ? 0 : smooth((s - 10.7) / 0.5);
        const [towelHand, otherHand]: readonly Place[] = [mix(hasTowel ? own(towelAt) : [-13, -9], own([bowlPlace[0] - 9, bowlPlace[1] - 6]), reaches), mix([12.6, -4], own([bowlPlace[0] + 9, bowlPlace[1] - 6]), reaches)];
        const isOver = s > SETS_DOWN - 1.6 && s < 17.4;
        if (!isOver) itself();
        g.save();
        g.beginPath();
        g.rect(left, top, right - left, sill - top + 0.5);
        g.clip();
        at(g, stands, sill, leans, SIZE, () => inPyjamas(g, leans, () => {
          const [px, py] = [x - stands + 16, y - sill + 38];
          const seesIt = Math.max(shakes, rubbed, 1 - smooth((s - FLIES) / 1), smooth((s - 17) / 0.5));
          head(g, host, {
            gaze: mix([-0.4, 0.9], [-1, Math.max(-0.4, Math.min(0.8, py / 26 + px / 400))], seesIt),
            open: Math.min(blinks(t, 9.2), 1 - 0.75 * shakes), brows: 1.4 * shakes, laughs: Math.max(0.9 * rubbed, 0.6 * takes),
          });
        }));
        g.restore();
        g.save();
        g.beginPath();
        g.rect(-440, -100, 440 + right - 1, 101);
        g.clip();
        if (isThere) {
          bowl(g, bowlPlace);
          for (let i = 0; i < 3; i++) {
            const p = ((t / 60) * 18 + i / 3) % 1;
            g.save();
            g.globalAlpha = 0.5 * Math.sin(Math.PI * p) * (1 - lifts) * smooth((s < 13 ? 1 : s - SETS_DOWN) / 0.6);
            line(g, light ? tone(0.36, ink.wall) : tone(0.7, [240, 226, 206]), 1.6, `M${bowlPlace[0] - 4 + i * 4} ${bowlPlace[1] - 13 - 9 * p}q2.4 -2.4 0 -4.8t0 -4.6`);
            g.restore();
          }
        }
        g.restore();
        // The frame and the sill are before whoever is in the room, and the arms go out over them.
        line(g, rim, 5, `M${left} ${sill}V${top}H${right}V${sill}`);
        line(g, shell, 3.4, `M${left} ${sill}V${top}H${right}V${sill}`);
        plate(g, shell, `M${board} ${sill}H${right + 8}V${sill + 5}H${board}Z`, 1);
        line(g, steelDark, 1.8, `M${board + 14} ${sill + 5.6}L${left - 12} -8M${left - 12} ${sill + 5.6}V-4`);
        g.save();
        g.beginPath();
        g.rect(-440, -100, 440 + right - 1.7, 101);
        g.clip();
        if (hasTowel) {
          const [hx, hy] = towelAt;
          plate(g, light ? tone(0.5, ink.lime) : wash(ink.lime, 0.5, 0.72), `M${hx - 7} ${hy - 4}Q${hx} ${hy - 9} ${hx + 7} ${hy - 4}L${hx + 9 + 1.5 * often(17)} ${hy + 13}Q${hx + 2} ${hy + 10} ${hx - 1} ${hy + 14}T${hx - 9} ${hy + 11}Z`, 0.8);
          line(g, wash(ink.lime, 1, 0.5), 1.4, `M${hx - 7.6} ${hy + 6}Q${hx} ${hy + 4} ${hx + 8} ${hy + 8}`);
        }
        at(g, stands, sill, leans, SIZE, () => {
          sleeve(g, [8.6, -26], otherHand, [1, 0.3]);
          sleeve(g, [-8.6, -26], towelHand, [-0.2, 1]);
        });
        g.restore();
        if (isOver) itself();
      },
    },
  };
};
