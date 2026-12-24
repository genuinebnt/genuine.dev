import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { branches, type Tip } from "../branches";
import { cherry } from "../cherry";
import { TAU, glow, seeded, type Look, type Pen, type Rand } from "../look";
import { EVENING_LAMP, twilight } from "../twilight";
import { springInks } from "./inks";
import { passing } from "./passing";

/** How many posts it takes until every blossom of the near bough is open. */
const ALL_OPEN = 24;
/** For each of the bough's clusters, the number of finished posts from which it is open. Under three quarters of them wait, two for each post; the others always are. */
function openingOrder(clusters: number): number[] {
  const mix = seeded(77);
  const shuffled = Array.from({ length: clusters }, (_, at) => ({ at, key: mix() })).sort((a, b) => a.key - b.key);
  const opensAt = new Array<number>(clusters).fill(0);
  for (const [i, { at }] of shuffled.slice(0, Math.min(ALL_OPEN * 2, Math.floor(clusters * 0.72))).entries()) opensAt[at] = (i % ALL_OPEN) + 1;
  return opensAt;
}

/** A snowy mountain over a still bay, a gate standing in the water, and a cherry bough in flower with paper lanterns. */
export function bay(look: Look) {
  const { light, tone, ground, isLit } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars } = backdrop(look);
  const { wash: evening, gleam } = twilight(look, 150);
  const { vermilion: VER, bark: BARK } = springInks(look);
  const { blossom, bud, petal, pinks } = cherry(look);
  const { limb, twigs } = branches(look);
  const { lantern, crane } = passing(look);
  const W = SCENE.sheet;
  /** Where the water meets the far shore. */
  const hz = 150;
  /** The twig ends the lanterns hang from: known once the bough is drawn, which is always before `near`. */
  let hooks: Tip[] = [];

  /** The gate, its feet at 0, 0. */
  const gate = (g: Pen) => {
    const k = light ? tone(0.92, VER) : tone(0.72, VER),
      k2 = light ? tone(1, [164, 52, 38]) : tone(0.46, VER),
      blk = light ? tone(0.86, [52, 50, 62]) : tone(0.34, [150, 150, 170]);
    g.fillStyle = k2;
    for (const m of [-1, 1]) {
      g.beginPath();
      g.moveTo(m * 21 - 1.4 + m * 5, 0);
      g.lineTo(m * 20 - 1.2 + m * 4.6, -23);
      g.lineTo(m * 20 + 1 + m * 4.6, -23);
      g.lineTo(m * 21 + 1.2 + m * 5, 0);
      g.fill();
    }
    for (const m of [-1, 1]) {
      const G = g.createLinearGradient(m * 20 - 3, 0, m * 20 + 3, 0);
      G.addColorStop(0, k);
      G.addColorStop(0.35, light ? tone(0.8, [232, 116, 88]) : tone(0.9, [240, 122, 92]));
      G.addColorStop(1, k2);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(m * 21.4 - 2.9, 0);
      g.lineTo(m * 18.6 - 2.4, -54);
      g.lineTo(m * 18.6 + 2.4, -54);
      g.lineTo(m * 21.4 + 2.9, 0);
      g.fill();
      g.fillStyle = blk;
      g.beginPath();
      g.moveTo(m * 21.4 - 3.4, 0.4);
      g.lineTo(m * 21.2 - 3.2, -6);
      g.lineTo(m * 21.2 + 3.2, -6);
      g.lineTo(m * 21.4 + 3.4, 0.4);
      g.fill();
    }
    g.fillStyle = k;
    g.fillRect(-27, -42, 54, 3.6);
    g.fillStyle = k2;
    g.fillRect(-27, -39, 54, 0.8);
    g.fillStyle = k2;
    g.fillRect(-3.2, -52, 6.4, 10);
    g.fillStyle = light ? tone(0.8, [236, 200, 120]) : tone(0.7, [236, 196, 116]);
    g.fillRect(-2.1, -51, 4.2, 7.6);
    g.fillStyle = k;
    g.beginPath();
    g.moveTo(-31, -57.4);
    g.quadraticCurveTo(0, -53.4, 31, -57.4);
    g.lineTo(30, -53.4);
    g.quadraticCurveTo(0, -49.8, -30, -53.4);
    g.fill();
    g.fillStyle = blk;
    g.beginPath();
    g.moveTo(-34, -61.8);
    g.quadraticCurveTo(0, -55.8, 34, -61.8);
    g.lineTo(32, -57);
    g.quadraticCurveTo(0, -53, -32, -57);
    g.fill();
  };

  const far = (g: Pen) => {
    const r = seeded(52);
    if (light) {
      stamp(g, sky([182, 206, 236], 0.6));
      evening(g);
      cloud(g, 1010, 24, 46);
      cloud(g, 1180, 60, 38, 0.7);
    } else {
      evening(g);
      stars(g, 40);
      const sx = 880,
        sy = 44,
        h = g.createRadialGradient(sx, sy, 10, sx, sy, 60);
      h.addColorStop(0, "rgba(244,226,214,.2)");
      h.addColorStop(1, "rgba(244,226,214,0)");
      g.fillStyle = h;
      g.fillRect(sx - 60, sy - 60, 120, 120);
      g.fillStyle = tone(0.8, [244, 232, 212]);
      g.beginPath();
      g.arc(sx, sy, 13, 0, TAU);
      g.fill();
      g.fillStyle = tone(0.66, [236, 220, 200]);
      for (const [x, y, R] of [
        [-4, -3, 4],
        [3, 2, 3],
        [-2, 6, 2.4],
        [6, -5, 2],
      ]) {
        g.beginPath();
        g.arc(sx + x, sy + y, R, 0, TAU);
        g.fill();
      }
    }

    // the mountain: long slopes, snow running down its gullies

    stamp(
      g,
      aside((g) => {
        const outline = () => {
          g.beginPath();
          g.moveTo(780, hz + 2);
          g.bezierCurveTo(880, 142, 934, 100, 966, 50);
          g.lineTo(971, 45);
          g.lineTo(978, 48);
          g.lineTo(986, 44);
          g.lineTo(995, 47);
          g.lineTo(1001, 44.5);
          g.lineTo(1006, 50);
          g.bezierCurveTo(1036, 98, 1090, 142, 1200, hz + 2);
          g.closePath();
        };
        const G = g.createLinearGradient(0, 44, 0, hz);
        G.addColorStop(0, tone(light ? 0.46 : 0.34, light ? [92, 120, 168] : [140, 162, 206]));
        G.addColorStop(1, tone(light ? 0.12 : 0.13, light ? [92, 120, 168] : [140, 162, 206]));
        outline();
        g.fillStyle = G;
        g.fill();
        g.save();
        outline();
        g.clip();

        // ridges
        const q = seeded(8);
        g.lineWidth = 0.6;
        for (let i = 0; i < 46; i++) {
          const x = 968 + (i / 46) * 36,
            s = (x - 986) * (2.1 + q() * 1.2),
            y0 = 52 + q() * 36,
            l = 20 + q() * 46;
          g.globalAlpha = 0.16 + q() * 0.2;
          g.strokeStyle =
            q() < 0.5 ? tone(light ? 0.62 : 0.5, light ? [84, 108, 152] : [170, 190, 226]) : tone(light ? 0.2 : 0.16, [120, 146, 190]);
          g.beginPath();
          g.moveTo(x + (s * (y0 - 46)) / 60, y0);
          g.lineTo(x + (s * (y0 + l - 46)) / 60, y0 + l);
          g.stroke();
        }
        g.globalAlpha = 1;

        // snow
        g.fillStyle = light ? "#fff" : tone(0.8, [226, 234, 248]);
        g.beginPath();
        g.moveTo(940, 40);
        g.lineTo(1030, 40);
        const teeth = [
          [1040, 86],
          [1031, 78],
          [1028, 90],
          [1022, 76],
          [1017, 82],
          [1013, 74],
          [1009, 107],
          [1002, 80],
          [998, 86],
          [994, 73],
          [989, 92],
          [985, 76],
          [981, 80],
          [976, 71],
          [970, 99],
          [964, 79],
          [960, 85],
          [956, 77],
          [949, 95],
          [944, 82],
          [934, 92],
        ];
        for (const [x, y] of teeth) g.lineTo(x, y - 6);
        g.closePath();
        g.fill();
        g.fillStyle = tone(light ? 0.2 : 0.5, [120, 146, 190]);
        g.globalAlpha = 0.5;
        g.beginPath();
        g.moveTo(1001, 44);
        g.lineTo(1040, 90);
        g.lineTo(1027, 84);
        g.lineTo(1020, 74);
        g.lineTo(1010, 72);
        g.lineTo(1004, 56);
        g.fill();
        g.globalAlpha = 1;
        g.restore();
        fadeLeft(g, 790, 930);
      }),
    );

    // mist, then a far shore of cherry trees in flower

    stamp(
      g,
      aside((g) => {
        const q = seeded(19);
        for (const [y, a] of [
          [128, 0.5],
          [141, 0.7],
        ]) {
          const G = g.createLinearGradient(0, y - 9, 0, y + 9);
          const k = light ? "246,247,249" : "8,10,16";
          // The mist of the night would lie across the evening's sky as a dark band.
          const thick = light ? a : a * (1 - look.hour.warm);
          G.addColorStop(0, `rgba(${k},0)`);
          G.addColorStop(0.5, `rgba(${k},${thick})`);
          G.addColorStop(1, `rgba(${k},0)`);
          g.fillStyle = G;
          g.fillRect(820, y - 9, 640, 18);
        }
        const shore = (x: number) => hz - 3 - Math.sin((x - 800) * 0.011) * 3 - Math.max(0, x - 1180) * 0.07;
        g.fillStyle = tone(light ? 0.26 : 0.17, light ? [96, 128, 120] : [120, 150, 150]);
        g.beginPath();
        g.moveTo(780, hz + 3);
        for (let x = 780; x <= W + 6; x += 5) g.lineTo(x, shore(x) - 1.4);
        g.lineTo(W + 6, hz + 3);
        g.fill();
        for (let i = 0; i < 46; i++) {
          const x = 800 + q() * 650,
            R = 5 + q() * 7 + Math.max(0, x - 1180) * 0.02,
            y = shore(x) - R * 0.5;
          // One number is passed over: the stream decides where everything after it stands.
          q();
          g.fillStyle = tone(light ? 0.4 : 0.24, BARK);
          g.fillRect(x - 0.5, y, 1, R * 0.8);
          for (let k = 0; k < 46; k++) {
            const a = q() * TAU,
              d = Math.sqrt(q()) * R;
            g.fillStyle = tone((light ? 0.5 : 0.3) + q() * 0.35, q() < 0.6 ? pinks.a : pinks.b);
            g.beginPath();
            g.arc(x + Math.cos(a) * d * 1.25, y + Math.sin(a) * d * 0.72, 0.7 + q() * 1.1, 0, TAU);
            g.fill();
          }
        }
        fadeLeft(g, 800, 960);
      }),
    );

    // a five-storey pagoda among them, where the bough leaves the sky over it free

    {
      const X = 1288,
        B = hz - 10;
      g.save();
      g.translate(X, B);
      g.scale(0.9, 0.9);
      const wall = light ? tone(0.3, [214, 170, 140]) : tone(0.34, [206, 150, 120]),
        roof = light ? tone(0.72, [74, 82, 104]) : tone(0.42, [132, 146, 180]),
        red = light ? tone(0.72, VER) : tone(0.5, VER),
        dark = tone(light ? 0.42 : 0.2, [120, 110, 120]);
      g.fillStyle = tone(light ? 0.3 : 0.2, [120, 110, 120]);
      g.fillRect(-11, -0.4, 22, 4.6);
      let y = 0;
      for (let i = 0; i < 5; i++) {
        const w = 17 - i * 2,
          h = 10 - i * 0.5,
          ew = w * 0.5 + 8.4 - i * 0.5;
        g.fillStyle = wall;
        g.fillRect(-w / 2, y - h, w, h);
        // It lights up floor by floor.
        const on = isLit(i * 2);
        if (on && light) glow(g, 0, y - h / 2, 14, EVENING_LAMP, 0.55);
        g.fillStyle = on ? (light ? "#ffd670" : "rgb(255,212,140)") : dark;
        for (const k of [-1, 0, 1]) g.fillRect(k * w * 0.29 - 1.2, y - h + 3, 2.4, h - 5);
        g.fillStyle = red;
        g.fillRect(-w / 2 - 1, y - 1.6, w + 2, 1.2);
        for (const k of [-1, -0.36, 0.36, 1]) g.fillRect((k * w) / 2 - 0.5, y - h, 1, h);
        g.fillStyle = roof;
        g.beginPath();
        g.moveTo(-ew - 1.6, y - h - 1.6);
        g.quadraticCurveTo(-ew * 0.55, y - h - 2.2, -w * 0.3, y - h - 6);
        g.lineTo(w * 0.3, y - h - 6);
        g.quadraticCurveTo(ew * 0.55, y - h - 2.2, ew + 1.6, y - h - 1.6);
        g.quadraticCurveTo(ew * 0.5, y - h + 1.6, 0, y - h + 1.3);
        g.quadraticCurveTo(-ew * 0.5, y - h + 1.6, -ew - 1.6, y - h - 1.6);
        g.fill();
        g.strokeStyle = light ? tone(0.4, [74, 82, 104]) : tone(0.62, [160, 176, 210]);
        g.lineWidth = 0.35;
        g.beginPath();
        for (let k = -3; k < 4; k++) {
          g.moveTo(k * w * 0.08, y - h - 5.8);
          g.quadraticCurveTo(k * w * 0.14, y - h - 2.4, k * ew * 0.27, y - h + 0.4);
        }
        g.stroke();
        y -= h + 5.4;
      }
      g.strokeStyle = roof;
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(0, y - 13);
      g.stroke();
      g.lineWidth = 0.6;
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        g.moveTo(-1.8 + k * 0.16, y - 2 - k * 1.5);
        g.lineTo(1.8 - k * 0.16, y - 2 - k * 1.5);
        g.stroke();
      }
      g.restore();
      const q = seeded(33);
      for (const [x, R] of [
        [1330, 15],
        [1314, 10],
        [1352, 13],
        [1374, 17],
        [1408, 15],
        [1262, 12],
      ]) {
        const y = hz - 9 - R * 0.3;
        for (let k = 0; k < 150; k++) {
          const a = q() * TAU,
            d = Math.sqrt(q()) * R;
          g.fillStyle = tone((light ? 0.66 : 0.42) + q() * 0.3, q() < 0.6 ? pinks.a : pinks.b);
          g.beginPath();
          g.arc(x + Math.cos(a) * d * 1.2, y + Math.sin(a) * d * 0.72, 0.7 + q() * 1.3, 0, TAU);
          g.fill();
        }
      }
    }

    // still water, with the mountain and the shore in it

    stamp(
      g,
      aside((g) => {
        const G = g.createLinearGradient(0, hz, 0, hz + 100),
          w = light ? [124, 162, 206] : [116, 146, 196];
        G.addColorStop(0, tone(light ? 0.3 : 0.2, w));
        G.addColorStop(0.35, tone(light ? 0.2 : 0.13, w));
        G.addColorStop(1, ground);
        g.fillStyle = G;
        g.fillRect(760, hz, W, 110);
        gleam(g, SCENE.left, hz, SCENE.width, 62);
        const q = seeded(44);
        g.fillStyle = tone(light ? 0.24 : 0.2, light ? [92, 120, 168] : [150, 170, 210]);
        g.globalAlpha = 0.5;
        g.beginPath();
        g.moveTo(900, hz);
        g.quadraticCurveTo(965, hz + 10, 986, hz + 44);
        g.quadraticCurveTo(1010, hz + 10, 1090, hz);
        g.fill();
        g.globalAlpha = 1;
        for (let i = 0; i < 170; i++) {
          const x = 1000 + q() * 440,
            y = hz + 1 + q() * q() * 22;
          g.fillStyle = tone((light ? 0.4 : 0.26) + q() * 0.2, pinks.a);
          g.globalAlpha = 0.55;
          g.fillRect(x, y, 2 + q() * 5, 0.6);
        }
        for (let i = 0; i < 120; i++) {
          const y = hz + 2 + q() ** 1.6 * 70,
            l = 8 + q() * 46;
          g.globalAlpha = 0.25 + q() * 0.35;
          g.strokeStyle = q() < 0.6 ? (light ? "#fff" : tone(0.42, [180, 200, 236])) : tone(light ? 0.4 : 0.06, w);
          g.lineWidth = 0.4 + q() * 0.4;
          const x = 790 + q() * 650;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + l, y);
          g.stroke();
        }
        g.globalAlpha = 1;
        fadeLeft(g, 790, 960);
      }),
    );

    // the gate, standing in the water

    const gx = 1092,
      gy = 178;
    g.save();
    g.translate(gx, gy);
    g.scale(1.12, -1.02);
    g.globalAlpha = light ? 0.24 : 0.3;
    gate(g);
    g.restore();
    // The ripples that cut the gate's reflection are water, so they take the same evening light as the bay around them.
    stamp(
      g,
      aside((g) => {
        g.beginPath();
        g.rect(gx - 40, gy, 80, 70);
        g.clip();
        g.strokeStyle = light ? tone(0.16, [124, 162, 206]) : tone(0.13, [116, 146, 196]);
        for (let i = 0; i < 22; i++) {
          g.lineWidth = 0.7 + i * 0.05;
          g.beginPath();
          g.moveTo(gx - 40, gy + 1.5 + i * 2.7);
          g.quadraticCurveTo(gx, gy + 1.5 + i * 2.7 + Math.sin(i) * 1.4, gx + 40, gy + 1.5 + i * 2.7);
          g.stroke();
        }
        gleam(g, SCENE.left, hz, SCENE.width, 62);
      }),
    );
    g.save();
    g.translate(gx, gy);
    g.scale(1.12, 1.12);
    gate(g);
    g.restore();
    for (const m of [-1, 1]) {
      g.strokeStyle = light ? "#fff" : tone(0.55, [180, 200, 236]);
      g.lineWidth = 0.6;
      g.beginPath();
      g.ellipse(gx + m * 24, gy + 0.6, 6, 1.2, 0, 0, TAU);
      g.stroke();
    }

    // the bough: dark bark, blossom at every twig's end and in clusters along the wood

    const bk = tone(light ? 0.72 : 0.42, BARK),
      bk2 = tone(light ? 0.4 : 0.24, BARK),
      q = seeded(5);
    const far = limb(
      g,
      [
        [W + 30, -24],
        [1396, 4],
        [1330, 14],
        [1262, 4],
        [1196, 14],
      ],
      8,
      1.2,
      bk2,
      r,
    );
    const farTips = twigs(g, far, r, bk2, 14, 40, 1.6, 0.2, 2);
    const S = limb(
      g,
      [
        [W + 40, 116],
        [1404, 96],
        [1352, 62],
        [1290, 56],
        [1232, 34],
        [1176, 40],
        [1132, 30],
      ],
      17,
      1.4,
      bk,
      r,
    );
    const tips = twigs(g, S, r, bk, 13, 58, 2.6, 0.1, 3);
    const opensAt = openingOrder(tips.length + Math.ceil((S.length - 12) / 5));
    let placed = 0;
    const cl = (x: number, y: number, n: number, R: number, sp: number, k: number, q: Rand) => {
      for (let i = 0; i < n; i++) {
        const a = q() * TAU,
          d = Math.sqrt(q()) * sp;
        const s = 0.55 + q() * 0.45;
        blossom(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, R * (0.75 + q() * 0.5), q() * TAU, s, k * (0.86 + q() * 0.14), q() * 3);
      }
    };
    /** A cluster on the near bough: in bud until its post is finished. It has numbers of its own, so that one opening leaves the others as they were. */
    const nearCluster = (x: number, y: number, n: number, R: number, sp: number) => {
      const own = seeded(700 + placed);
      if (look.finished >= opensAt[placed++]) return cl(x, y, n, R, sp, 1, own);
      for (let i = 0; i < n; i++) {
        const a = own() * TAU,
          d = Math.sqrt(own()) * sp * 0.7;
        bud(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 2.1 + own() * 0.7, own() * TAU);
      }
    };
    for (const [x, y] of farTips) cl(x, y, 4, 3.2, 7, light ? 0.6 : 0.46, q);
    for (let i = 6; i < far.length; i += 6) cl(far[i][0], far[i][1], 3, 3.2, 7, light ? 0.6 : 0.46, q);
    for (const [x, y, a] of tips) {
      if (q() < 0.24) for (let k = 0; k < 2; k++) bud(g, x + q() * 3, y + q() * 3, 2.2, a + (q() - 0.5) * 1.4);
      else nearCluster(x, y, Math.floor(2 + q() * 3), 4.4, 6);
    }
    for (let i = 8; i < S.length - 4; i += 5)
      if (q() < 0.72) nearCluster(S[i][0] + (q() - 0.5) * 8, S[i][1] + (q() - 0.3) * 10, Math.floor(3 + q() * 4), 4.8, 9);

    // petals lying on the water
    for (let i = 0; i < 64; i++) {
      const x = 960 + q() * 470,
        y = hz + 6 + q() * 30;
      petal(g, x, y, q() * 0.6 - 0.3, 2.2 + q() * 1.8, 0.4, light ? 0.95 : 0.8);
    }

    // the lanterns hang where a low twig ends
    const low = tips.filter(([, y]) => y > 40);
    const nearest = (x: number) => low.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
    hooks = ownOf("spring", look).lanterns ? [1168, 1240, 1396].map(nearest) : [];
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;

    // two cranes cross in front of the mountain
    const u = ((t / 12 + 0.36) % 1) / 0.72;
    if (moving && u < 1) {
      const f = Math.min(1, u * 6, (1 - u) * 6);
      for (const [i, [dx, dy, s]] of [
        [0, 0, 0.95],
        [-34, 11, 0.8],
      ].entries())
        crane(g, 836 + u * 290 + dx, 62 - u * 40 + dy + Math.sin(q + i) * 2, s, Math.sin(q * 5 - i * 1.1 + 1.2), f);
    }

    // light on the ripples
    const e = seeded(4);
    for (let i = 0; i < 26; i++) {
      const x = 940 + e() * 490,
        y = hz + 4 + e() * 32,
        a = 0.5 + 0.5 * Math.sin(q * 2 + i * 2.1);
      g.globalAlpha = a * (light ? 0.9 : 0.5);
      g.strokeStyle = i % 3 === 0 && isLit(i) ? "rgb(255,190,120)" : light ? "#fff" : tone(0.6, [180, 200, 236]);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x - 3 - a * 4, y);
      g.lineTo(x + 3 + a * 4, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    // The red one comes on first: unlit beside the white ones it looks burnt out.
    const turns = [1, 0, 2];
    hooks.forEach(([x, y], i) =>
      lantern(g, x, y, [9, 13, 7][i], [0.86, 1.12, 1][i], Math.sin(q + i * 1.7) * 0.05, i === 1, isLit(turns[i]) ? 1 - 0.05 * (1 + Math.sin(q * 7 + i)) : 0),
    );

    // petals on the wind, a few at a time
    if (!moving) return;
    const p = seeded(15);
    for (let i = 0; i < 34; i++) {
      const a = (p() + t / 12) % 1,
        x0 = 1450 - p() * 420,
        d = 260 + p() * 240,
        x = x0 - a * d,
        y = 20 + p() * 90 + a * (90 + p() * 60) + Math.sin(a * 14 + i) * 7,
        z = p();
      g.globalAlpha = Math.min(1, Math.sin(a * Math.PI) * 2.4) * Math.min(1, Math.max(0, (x - 740) / 90));
      petal(g, x, y, a * 9 + i, 3 + z * 2.6, Math.cos(a * 22 + i), 1);
    }
    g.globalAlpha = 1;
  };
  return { far, near };
}
