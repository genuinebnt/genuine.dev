import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { stillAwake } from "./stillAwake";

/** Where the lady stands, over the small thing that throws her there, and how high over it her shoes are. */
const [LADY, OVER] = [58, -11];
/** How far beside her the cat leans, comes to lie, and sits down after that: it goes right through her. */
const [LEANS_AT, LIES_AT, SITS_AT] = [-29, 4, 27];
/** Ten seconds from one side, and ten from the other. */
const HALF = 10;
/** All of it is larger than it is written here, round the place where she stands. */
const LARGER = 1.17;
/** Its body in one moment: rump, shoulders, head, how that is turned, the tail by its bend and its tip, and the four paws, those behind first. */
type Pose = { rump: Place; chest: Place; head: Place; nods: number; bend: Place; tip: Place; paws: readonly [Place, Place, Place, Place] };
const STANDS: Pose = { rump: [-11, -15], chest: [8, -15.6], head: [17, -23], nods: 0, bend: [-20, -22], tip: [-15, -39], paws: [[-14, 0], [-9, 0], [6, 0], [11, 0]] };
/** All its love goes to her leg, and there is nothing. */
const LEANS: Pose = { rump: [-7, -14.6], chest: [12, -15], head: [21.6, -22], nods: 0.3, bend: [-16, -24], tip: [-9, -40], paws: [[-18, 0], [-13, 0], [-1, 0], [4, 0]] };
/** Half way down it is on two legs, and those are the wrong ones. */
const TIPS: Pose = { rump: [-8, -15], chest: [11, -11], head: [21, -12.6], nods: 0.9, bend: [-20, -20], tip: [-26, -30], paws: [[-13, 0], [-3, -7], [3, 0], [16, -8]] };
/** And there it lies, flat on its belly, with all four of them in front of it and behind it. */
const FALLEN: Pose = { rump: [-12, -6.8], chest: [9, -6.4], head: [20, -10.4], nods: 0.3, bend: [-24, -10], tip: [-29, -20], paws: [[-23, 0], [-18, 0], [19, 0], [24, 0]] };
const SITS: Pose = { rump: [-5, -7.6], chest: [2, -18], head: [5.4, -28.4], nods: -0.3, bend: [-17, -1], tip: [-22, -5], paws: [[-1, 0], [4, 0], [6, 0], [10, 0]] };
const WASHES: Pose = { ...SITS, head: [6, -26.4], nods: 0.42, paws: [[-1, 0], [4, 0], [13.4, -21], [9, 0]] };
/** From one pose to the next, with the second at which it is there. A page opens while it leans. */
const POSES: readonly (readonly [number, Pose])[] = [[0, LEANS], [0.8, LEANS], [1.25, TIPS], [1.7, FALLEN], [3.1, FALLEN], [4, SITS], [6.9, SITS], [7.3, WASHES], [8.5, WASHES], [8.9, SITS], [9.3, STANDS], [9.7, LEANS], [HALF, LEANS]];
/** Its way through her, seen from her, for one half. It gets up on the far side, and there it begins again. */
const WAY = waypoints([[0, LEANS_AT, 0], [0.7, LEANS_AT, 0], [1.7, LIES_AT, 0], [3.1, LIES_AT, 0], [4, SITS_AT, 0], [8.9, SITS_AT, 0], [9.6, -LEANS_AT, 0], [HALF, -LEANS_AT, 0]]);

const between = (a: Pose, b: Pose, k: number): Pose => ({
  rump: mix(a.rump, b.rump, k), chest: mix(a.chest, b.chest, k), head: mix(a.head, b.head, k), nods: a.nods + (b.nods - a.nods) * k, bend: mix(a.bend, b.bend, k), tip: mix(a.tip, b.tip, k),
  paws: a.paws.map((paw, i) => mix(paw, b.paws[i], k)) as unknown as Pose["paws"],
});
const poseAt = (s: number): Pose => {
  const next = POSES.findIndex(([when]) => when > s);
  const [[from, a], [to, b]] = [POSES[next - 1], POSES[next]];
  return between(a, b, smooth((s - from) / (to - from)));
};

/** TIL: one cannot lean on a lady of light. The cat finds that out once from this side and once from that, and looks up at her as if she had stepped aside. */
export const nothingToLeanOn: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, wash, steel, steelDark, screen, plate, street, shade, shine, glass, pale, near, farSign, hint, behind, burns, window: farLamp, pick, TAU } = kit;
  const [fur, furDark, spots, white] = [pick("#dcb78f", "#bd9c7f"), pick("#b98e66", "#8f7360"), pick("#6e4a3c", "#5a4038"), light ? "#ffffff" : tone(0.86, [226, 222, 244])];
  const eyeInk = pick("#ffd35e", "#ffd97c");
  const hers = (alpha: number) => `rgba(${ink.cyan},${alpha})`;
  const also = (alpha: number) => `rgba(${ink.pink},${alpha})`;

  const larger = (g: Pen, draw: () => void) => at(g, LADY * (1 - LARGER), 0, 0, LARGER, draw);
  /** The arcade: shops one after the other, shut. */
  const arcade = (g: Pen) => {
    fill(g, pale, `M-330 0V-50H230V0Z`);
    fill(g, near, "M-330 -50H230V-53H-330Z");
    for (let i = 0; i < 8; i++) {
      const x = -316 + i * 71;
      fill(g, near, `M${x} 0V-31Q${x + 24} -44 ${x + 48} -31V0Z`);
      line(g, pale, 1.1, Array.from({ length: 4 }, (_, k) => `M${x + 4} ${-27 + k * 6.6}H${x + 44}`).join(""));
    }
    // Every shop here is shut, and none of its signs has been told.
    farSign(g, ink.cyan, "M-161 -23V-7M-156.6 -23V-7");
    farSign(g, ink.pink, "M-94 -16a7 7 0 1 0 14 0a7 7 0 1 0 -14 0");
    farSign(g, ink.amber, "M-12 -22a6.6 6.6 0 1 0 6 9.4a7.4 7.4 0 0 1 -6 -9.4Z");
    farSign(g, ink.cyan, "M120 -10l6 -12l6 12l6 -12l6 12");
    farSign(g, ink.amber, "M196 -23V-7M200.4 -23V-7");
  };
  /** She is thin light, 72 high, and sells something: a short dress, a bob, a hand that greets everybody. `a` is how far she has turned. */
  const lady = (g: Pen, a: number, breath: number, greets: number) => {
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    const w = (half: number) => half * (0.8 + 0.2 * cos);
    const [much, skin] = [light ? 0.92 : 0.8, light ? tone(0.2, ink.pink) : tone(0.86, [214, 240, 246])];
    for (const side of [-1, 1]) {
      const [x, knee] = [side * 3.6 * cos, side * 2.8 * cos + 1.2 * sin];
      line(g, hers(much), 2.6, `M${x} -22L${knee} -12L${x} -3.4`);
      fill(g, also(much), `M${x - 2} -.4L${x - 2.2} -4.6H${x + 1.6}Q${x + 2.4 + 3 * sin} -2.4 ${x + 3 + 3.6 * sin} 0H${x + 1}L${x - 0.6} -2.4L${x - 1} 0Z`);
    }
    // One hand on her hip, and the other up.
    line(g, hers(much), 2.3, `M${-w(6.4)} -49L${-w(12.6 + 0.4 * breath)} -41.4L${-w(5.4)} -35.4`);
    const hand: Place = [w(15.4) + 2.4 * greets, -58.4];
    line(g, hers(much), 2.3, `M${w(6.4)} -49L${w(13.4)} -46L${hand}`);
    for (const lean of [-0.5, 0, 0.5]) line(g, hers(much), 1.1, `M${hand}l${4.2 * Math.sin(lean + 0.16 * greets)} ${-4.2 * Math.cos(lean + 0.16 * greets)}`);
    // The dress swings after her when she turns.
    const swing = -2.4 * sin;
    const dress = `M${-w(6.6)} -50.4Q${-w(6)} -42 ${-w(4.8)} -36.6C${-w(8)} -30 ${-w(12)} -24 ${-w(13.4) + swing} -18.4Q${-w(9) + swing} -20.6 ${-w(4.6) + swing} -18T${w(4.6) + swing} -18T${w(13.4) + swing} -18.4C${w(12)} -24 ${w(8)} -30 ${w(4.8)} -36.6Q${w(6)} -42 ${w(6.6)} -50.4Q0 -44 ${-w(6.6)} -50.4Z`;
    fill(g, hers(light ? 0.5 : 0.4), dress);
    line(g, hers(much), 1.2, dress);
    line(g, also(much), 2.6, `M${-w(4.8)} -36.6Q0 -35 ${w(4.8)} -36.6`);
    line(g, skin, 3.4, `M0 -48.6L${0.6 * breath} -55`);
    at(g, 0.6 * breath, -54, 0.05 * greets, 1, () => {
      fill(g, also(much), "M-11.6 -2.4C-12.6 -8 -11 -20.4 0 -20.4S12.6 -8 11.6 -2.4Q8 -.6 5 -3H-5Q-8 -.6 -11.6 -2.4Z");
      const x = 4.4 * sin;
      oval(g, skin, x, -8.4, 6.8, 7.4);
      // A fringe, parted on one side.
      fill(g, also(1), `M${x - 7.4} -7C${x - 8} -18.4 ${x + 8} -18.4 ${x + 7.4} -7Q${x + 6} -12 ${x + 1.6} -14Q${x - 4.4} -13 ${x - 7.4} -7Z`);
      line(g, light ? tone(0.86, ink.line) : tone(0.16, ink.wall), 1.1, `M${x - 4.2} -7.6q1.4 1.5 2.8 0M${x + 1.4} -7.6q1.4 1.5 2.8 0`);
      line(g, wash(ink.pink, 1, 0.9), 1.2, `M${x - 2.2} -4.4q2.2 2 4.4 0`);
      for (const side of [-1, 1]) oval(g, wash(ink.amber, 1, 1), side * 8.6 + 0.6 * sin, -1, 1.3);
    });
  };
  /** It has a white chest, white paws, and an opinion. `faces` is where it looks: right at 1, left at -1, and between these two at us. */
  const cat = (g: Pen, pose: Pose, open: number, { faces, licks, loves, startled, walks, cross }: { faces: number; licks: number; loves: number; startled: number; walks: number; cross: number }) => {
    const beside = ([x, y]: Place): Place => [x * faces, y];
    const [rump, chest, head, bend, tip] = [pose.rump, pose.chest, pose.head, pose.bend, pose.tip].map(beside);
    const round = 1 - Math.abs(faces);
    /** Of two that belong together the one further away is darker. */
    const further = (side: 1 | -1, draw: (colour: string) => void) => {
      draw(fur);
      g.save();
      g.globalAlpha *= Math.max(0, side * faces);
      draw(furDark);
      g.restore();
    };
    const leg = (i: number, from: Place) => {
      const side = i % 2 ? 1 : -1;
      const strides = [1, -1, -1, 1][i] * walks;
      const start: Place = [from[0] + side * 3 * round, from[1]];
      const to: Place = [(pose.paws[i][0] + 3.4 * strides) * faces + side * 3.4 * round, pose.paws[i][1] - Math.max(0, 1.8 * strides)];
      further(side, (colour) => line(g, colour, 4, `M${start}L${mix(start, to, 0.78)}`));
      line(g, white, 3.8, `M${mix(start, to, 0.8)}L${to[0] + faces} ${to[1] - 1.6}`);
    };
    const legs = (side: 0 | 1) => {
      leg(side, [rump[0] + (side ? 1 : -1) * faces, rump[1] + 1]);
      leg(2 + side, [chest[0] + side * faces, chest[1] + 2 + (side ? 0 : 1.4 * licks)]);
    };
    const tail = `M${rump[0] - 3 * faces} ${rump[1] - 1}Q${bend} ${tip}`;
    line(g, fur, 3.6, tail);
    // Rings to the end of its tail, and that is dark.
    g.save();
    g.lineCap = "butt";
    g.setLineDash([2.2, 4]);
    g.lineDashOffset = -7;
    line(g, spots, 3.6, tail);
    g.restore();
    oval(g, spots, ...tip, 1.8);
    legs(faces > 0 ? 1 : 0);
    line(g, fur, 13, `M${rump}L${chest[0] + 0.01} ${chest[1]}`);
    // Its spots go from the shoulders to the rump, in two rows.
    const [dx, dy] = [rump[0] - chest[0], rump[1] - chest[1]];
    const long = Math.hypot(dx, dy) || 1;
    for (const [along, across, r] of [[-0.02, -3.4, 1.7], [0.26, -4, 1.9], [0.54, -3.8, 1.9], [0.84, -3.4, 1.8], [0.12, 0.8, 1.5], [0.4, 0.6, 1.7], [0.7, 0.8, 1.7], [0.98, 0.4, 1.5]] as const) {
      oval(g, spots, chest[0] + dx * along + (dy / long) * across * faces, chest[1] + dy * along - (Math.abs(dx) / long) * across, r, r * 0.8);
    }
    line(g, white, 5.4, `M${chest[0] + 3 * faces} ${chest[1] + 1}l${0.4 * faces} 2.6`);
    legs(faces > 0 ? 0 : 1);
    line(g, fur, 8, `M${chest[0] + faces} ${chest[1] - 2}L${head[0] - 2 * faces} ${head[1] + 2}`);
    at(g, ...head, (pose.nods - 0.1 * licks) * faces, 1.12, () => {
      const back = (2.4 * loves + 3 * cross - startled) * faces;
      const ear = (side: 1 | -1) => {
        // The further one stands a little more to the middle.
        const near = 0.5 - 0.5 * side * faces;
        const [outer, point, inner] = [8.4 - near, 6.4 + 0.6 * near, 2 - 1.4 * near].map((x) => side * x);
        further(side, (colour) => fill(g, colour, `M${inner} ${-5 - 1.4 * near}L${point - back} -12.6L${outer} -3.6Z`));
      };
      ear(faces > 0 ? 1 : -1);
      oval(g, fur, 0, 0, 8.4, 7.3);
      ear(faces > 0 ? -1 : 1);
      const x = 2.4 * faces;
      line(g, spots, 1.2, `M${x - 2.6} -6.8V-4.8M${x} -7V-5M${x + 2.6} -6.8V-4.8`);
      fill(g, white, `M${x - 5.2} 2.2Q${x} -2 ${x + 5.2} 2.2Q${x + 4.6} 6.6 ${x} 6.8Q${x - 4.6} 6.6 ${x - 5.2} 2.2Z`);
      const shut = Math.max(loves, licks);
      for (const eye of [x - 3.4, x + 3.2]) {
        if (shut > 0.5 || open < 0.3) line(g, light ? "#ffffff" : tone(0.1, ink.wall), 1, `M${eye - 1.6} -1.6q1.6 ${loves > 0.5 ? -1.8 : 1.6} 3.2 0`);
        else { oval(g, eyeInk, eye, -1.8, 2 + 0.5 * startled, (2 + 0.7 * startled) * open); oval(g, screen, eye + 0.3 * faces, -1.8, 0.8 + 0.5 * startled, (1.7 + 0.2 * startled) * open); }
      }
      if (cross > 0.05) {
        // Lids that come down to the nose, and a mouth that does the same.
        g.save();
        g.globalAlpha = cross;
        for (const [eye, side] of [[x - 3.4, 1], [x + 3.2, -1]] as const) {
          fill(g, fur, `M${eye - 3} -5.4H${eye + 3}V${-3 + 0.9 * side}L${eye - 3} ${-3 - 0.9 * side}Z`);
          line(g, light ? tone(0.9, ink.line) : tone(0.1, ink.wall), 1.1, `M${eye - 2.8} ${-3.1 - 0.9 * side}L${eye + 2.8} ${-3.1 + 0.9 * side}`);
        }
        line(g, light ? tone(0.9, ink.line) : tone(0.2, ink.wall), 0.9, `M${x - 2.2} 5.2Q${x} 3.2 ${x + 2.2} 5.2`);
        g.restore();
      }
      fill(g, wash(ink.pink, 0.9, 0.9), `M${x - 0.4 * faces - 1.3 + 1.3 * faces} 1.2h2.6l-1.3 1.6Z`);
      if (licks > 0.2) oval(g, wash(ink.pink, 0.7, 0.9), x + (2.6 + licks) * faces, 4.6, 1.5, 2);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => arcade(g));
        street(g, 5);
        line(g, steelDark, 1.6, `M${LADY + 12} -2.4Q${LADY + 40} 0 ${LADY + 74} -2T230 -2`);
        larger(g, () => {
          shade(g, LADY, -1, 14);
          plate(g, steel, `M${LADY - 11} -1.4Q${LADY - 11} -5 ${LADY - 7} -5H${LADY + 7}Q${LADY + 11} -5 ${LADY + 11} -1.4Z`, 0.9);
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % (2 * HALF);
        behind(g, () => at(g, -78, -52, 0.16 * often(8), 1, () => {
          line(g, near, 1.2, "M0 0V9");
          fill(g, near, "M-6 13Q-5 8 0 8T6 13Z");
          fill(g, burns ? farLamp(ink.lamp, 0.5) : hint(ink.amber, 0.3), "M-4 13H4Q3 15.4 0 15.4T-4 13Z");
        }));
        // The second time it comes from the other side.
        const [u, side] = [s % HALF, s < HALF ? 1 : -1];
        const x = LADY + side * WAY(u)[0];
        const pose = poseAt(u);
        // While it sits there it turns round to her, and has a look at us on the way.
        const faces = side * (1 - 2 * smooth((u - 3.6) / 0.9));
        const washes = smooth((u - 7.2) / 0.3) * (1 - smooth((u - 8.3) / 0.3));
        const own = {
          faces,
          licks: washes * (0.5 + 0.5 * Math.sin(u * 8)),
          loves: 1 - smooth((u - 0.7) / 0.2) + smooth((u - 9.2) / 0.4),
          startled: smooth((u - 0.9) / 0.2) * (1 - smooth((u - 3.4) / 0.5)),
          walks: smooth((u - 8.9) / 0.2) * (1 - smooth((u - 9.5) / 0.2)) * Math.sin(u * 12),
          cross: smooth((u - 4) / 0.4) * (1 - smooth((u - 6.9) / 0.4)),
        };
        const wags = (2.4 + 2 * own.cross) * often(24 + 24);
        const alive: Pose = { ...pose, tip: [pose.tip[0] + wags, pose.tip[1] + 0.4 * wags], chest: [pose.chest[0], pose.chest[1] + 0.3 * often(20)] };
        const itself = () => {
          shade(g, x, -0.8, 17);
          at(g, x, -0.8, 0, 1, () => cat(g, alive, blinks(t, 8), own));
        };
        // Whatever goes through her tears her into strips for a moment, and once more when it gets up.
        const torn = smooth((u - 0.85) / 0.15) * (1 - smooth((u - 2) / 0.3)) + 0.6 * smooth((u - 3.1) / 0.1) * (1 - smooth((u - 3.6) / 0.2));
        const flickers = 1 - 0.45 * torn * (0.5 + 0.5 * Math.sin(u * 15));
        const she = () => {
          const draw = () => at(g, LADY, OVER, 0, 1, () => lady(g, 0.72 * Math.sin((t / 60) * TAU * 3 - 0.5), often(9), often(24)));
          if (torn < 0.02) return draw();
          // Her smile stays where it is. The strips get wilder further down.
          for (let i = 0; i < 8; i++) {
            g.save();
            g.beginPath();
            g.rect(LADY - 60, -96 + i * 12, 120, 12.1);
            g.clip();
            g.globalAlpha *= flickers;
            g.translate(torn * (0.6 + 1.1 * i) * Math.sin(i * 2.6 + u * 9), 0);
            draw();
            g.restore();
          }
        };
        larger(g, () => {
          // Light that is made of lines, and they climb. It is wiped out of her alone, and of what is behind her.
          const [top, foot] = [-90, OVER + 2];
          const cone = g.createLinearGradient(0, -5, 0, top);
          for (const [share, much] of [[0, 0.44], [0.3, 0.16], [1, 0]] as const) cone.addColorStop(share, hers(much * (light ? 0.7 : 0.8)));
          fill(g, cone, `M${LADY - 5} -5C${LADY - 22} -16 ${LADY - 24} -40 ${LADY - 24} ${top}H${LADY + 24}C${LADY + 24} -40 ${LADY + 22} -16 ${LADY + 5} -5Z`);
          she();
          g.save();
          g.globalCompositeOperation = "destination-out";
          g.fillStyle = `rgba(0,0,0,${0.6 + 0.1 * often(40)})`;
          const climbs = 2.4 - ((t / 60) * 30 * 2.4) % 2.4;
          for (let y = top + climbs - 2.4; y < foot; y += 2.4) g.fillRect(LADY - 26, y, 52, light ? 0.5 : 0.66);
          g.restore();
          shine(g, LADY, -44, 50, 0.9 + 0.1 * often(7), ink.cyan);
          oval(g, glass(hers(0.7), `rgb(${ink.cyan})`), LADY, -5, 5, 1.3);
          itself();
          // She is only light, and so her legs are to be seen on it as well.
          g.save();
          g.beginPath();
          g.rect(LADY - 34, -42, 68, 42);
          g.clip();
          g.globalAlpha = 0.62;
          she();
          g.restore();
        });
      },
    },
  };
};
