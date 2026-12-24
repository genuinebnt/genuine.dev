import { ownOf } from "../../themeOptions";
import { kit } from "../kit";
import { EVENING_LAMP } from "../twilight";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";

function sliceInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    line: pick([68, 76, 96], [208, 212, 236]),
    sky: pick([84, 164, 224], [38, 48, 122]),
    dusk: pick([232, 244, 246], [140, 96, 164]),
    cloud: pick([170, 198, 228], [96, 100, 168]),
    sea: pick([92, 176, 212], [56, 88, 158]),
    leaf: pick([110, 170, 96], [70, 122, 110]),
    grass: pick([152, 194, 104], [84, 130, 108]),
    roof: pick([92, 120, 156], [92, 108, 166]),
    tile: pick([196, 108, 86], [186, 112, 108]),
    wall: pick([246, 236, 216], [190, 182, 196]),
    stone: pick([176, 178, 182], [112, 114, 148]),
    wood: pick([166, 126, 96], [150, 122, 118]),
    red: pick([222, 86, 78], [240, 116, 104]),
    yellow: pick([244, 196, 74], [252, 216, 120]),
    teal: pick([70, 172, 172], [116, 206, 210]),
    pink: pick([240, 158, 160], [244, 162, 178]),
    ginger: pick([232, 156, 84], [232, 162, 104]),
    lamp: [255, 224, 150],
  } satisfies Record<string, Rgb>;
}

/** What the town is built from, and who spends the afternoon there. `on` from 0 to 1 is how awake one is, `since` the seconds it has been. */
export function sliceThings(look: Look) {
  const { light, tone, isLit } = look;
  const { cat: hasCat } = ownOf("slice", look);
  const ink = sliceInks(look);
  const pens = kit(look, ink.line);
  const { line, wash, form, draw, disc, plate, at, lamp, label } = pens;
  const white = light ? "#ffffff" : tone(0.78, [230, 232, 248]);
  const dark = light ? "#3a4256" : "#141829";
  const pane = light ? tone(0.36, ink.sky) : `rgb(${ink.lamp})`;

  /** A sparrow on its two legs, 11 high. */
  const bird = (g: Pen, x: number, y: number, s: number, i: number, hop = 0) =>
    at(g, x, y - hop, (i % 3 ? 1 : -1) * s, () => {
      const back = light ? tone(0.8, ink.wood) : tone(0.9, ink.wood);
      draw(g, "M-.6 0L-.4-2.4M1.8 0L1.4-2.4M-.6 0l1.4 0M1.8 0l1.4 0", 0.7);
      form(g, "M-3-5.4L-8.6-6.6L-8.2-4.4L-3-2.8Z", back, 0.45);
      disc(g, 0, -4.4, 4.3, back, 0.5, 2.8, -0.24);
      disc(g, 1.4, -3.5, 2.7, light ? "#fff6e6" : tone(0.9, [236, 226, 206]), 0, 1.7, -0.3);
      disc(g, 3.4, -7.6, 2.6, back, 0.5);
      disc(g, 4.1, -7, 1.2, light ? "#fff6e6" : tone(0.9, [236, 226, 206]), 0);
      disc(g, 4, -8.2, 0.55, dark, 0);
      form(g, "M5.6-8.4L8.2-7.4L5.6-6.6Z", wash(ink.yellow, 1), 0.35);
      form(g, "M1.6-5.4C-1-6.4-4-5.4-5.4-4C-3-3 .4-3.2 1.6-5.4Z", tone(light ? 0.95 : 0.7, ink.wood), 0.4);
    });
  const cat = (g: Pen, x: number, y: number, s: number, colour: Rgb, on = 0, since = 0) =>
    hasCat &&
    at(g, x, y, s, () => {
      // Folded up like a loaf. One eye opens when somebody comes.
      const fur = wash(colour, 0.74);
      const tail = Math.sin(since * 3) * 4 * on;
      const t = `M10-2C16-1 ${(17 + tail).toFixed(1)}-6 ${(14 + tail).toFixed(1)}-11`;
      draw(g, t, 4, line);
      draw(g, t, 2.9, fur);
      form(g, "M-11 0C-12-7-7-11 0-11C8-11 13-7 12 0Z", fur, 0.65);
      draw(g, "M1-11C1.6-8.6 1.6-7.6 1-6M5-10.6C5.8-8.4 6-7.4 5.6-6M8.6-9C9.4-7.4 9.6-6.6 9.2-5.4", 1, wash(colour, 1));
      form(g, "M-15-8C-16-14.6-4-14.6-4.6-8C-5-4-14.6-4-15-8Z", fur, 0.65);
      for (const [a, b, c] of [[-14.4, -11, -13.8], [-5, -8, -5.6]]) form(g, `M${a} -10.6L${c} -15.4L${b} -12.6Z`, fur, 0.55);
      const eye = Math.min(1, on * 1.2) * 1.1;
      for (const [i, ex] of [-12, -7.6].entries()) {
        if (i === 0 && eye > 0.1) (disc(g, ex, -9.2, 1.1, white, 0.35, eye), disc(g, ex, -9.2, 0.6, dark, 0, eye * 0.8));
        else draw(g, `M${ex - 1.2} -9.4q1.2 1.1 2.4 0`, 0.65);
      }
      draw(g, "M-10.6-7.6L-9.8-7L-9-7.6M-9.8-7L-9.8-6.4M-15-7.4L-18-8M-15-6.4L-17.8-6M-4.8-7.4L-2-8M-4.8-6.4L-2.2-6", 0.45);
      if (!on) for (const [dx, dy, r] of [[-1, -16, 2.6], [3, -20, 3.4]]) label(g, "z", dx, dy, r * 1.7, tone(0.5, ink.line));
    });
  const vending = (g: Pen, x: number, y: number, s: number, on = 0, since = 0) =>
    at(g, x, y, s, () => {
      if (isLit(1)) glow(g, 0, -22, 29, light ? EVENING_LAMP : ink.lamp, 0.5);
      plate(g, -10, -34, 20, 34, 1.4, wash(ink.red, 0.8), 0.7);
      plate(g, -8, -31.6, 12.6, 17.6, 0.6, light ? "#f4fbff" : "#fff3d4", 0.5);
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 4; i++) plate(g, -6.8 + i * 2.9, -30.6 + r * 5.6, 2, 3.8, 0.6, wash([ink.teal, ink.yellow, ink.pink, ink.leaf, ink.red][(i + r * 2) % 5], 0.86), 0.25);
        draw(g, `M-8 ${-26.4 + r * 5.6}l12.6 0`, 0.35);
      }
      plate(g, -8, -12.8, 12.6, 4, 0.5, white, 0.4);
      label(g, "npm i", -1.7, -10.7, 3.5);
      plate(g, -7.4, -7, 11.4, 4.4, 0.6, dark, 0.4);
      for (const v of [-29, -26, -23]) disc(g, 7.2, v, 0.9, white, 0.3);
      lamp(g, 7.2, -18.6, 0.8, ink.leaf, on ? 1 : 0.4, 6);
      plate(g, 5.9, -15, 2.6, 5, 0.3, dark, 0);
      if (on) {
        // One was asked for. A good many arrive.
        const n = Math.min(9, Math.floor(since * 4) + 1);
        for (let i = 0; i < n; i++) {
          const u = Math.min(1, since * 4 - i);
          const to = [14, 18, 22, 16, 20, 18, 26, 24, 22][i];
          const up = [0, 0, 0, 4.2, 4.2, 8.4, 0, 4.2, 8.4][i];
          at(g, 3 + (to - 3) * u, -up - 2 - Math.sin(u * Math.PI) * 6, 1, () => plate(g, -1.6, -1.8, 3.2, 3.8, 0.7, wash([ink.teal, ink.yellow, ink.pink][i % 3], 0.9), 0.35), (1 - u) * 5);
        }
      }
    });
  /** `turn` is how far its wheels have gone round. */
  const bicycle = (g: Pen, x: number, y: number, s: number, on = 0, since = 0, turn = since * 5 * on) =>
    at(g, x, y, s, () => {
      for (const dx of [-10.4, 10.4]) at(g, dx, -7, 1, () => {
        disc(g, 0, 0, 6.6, "rgba(0,0,0,0)", 1.2);
        for (let i = 0; i < 5; i++) at(g, 0, 0, 1, () => draw(g, "M0-6.4L0 6.4", 0.3), (i / 5) * Math.PI);
        disc(g, 0, 0, 1, dark, 0);
      }, turn);
      draw(g, "M-10.4-7L-3.6-17L6-17L-1-7ZM-3.6-17L-1-7L-10.4-7M6-17L10.4-7M6-17L5-21L8.4-21.4", 1.4, wash(ink.teal, 0.95));
      draw(g, "M-3.6-17L-4.4-20", 1.1);
      form(g, "M-8-21.4C-6-22 -2-22-1-20.4L-7-19.6Z", dark, 0.4);
      disc(g, -1, -7, 1.9, white, 0.6);
      form(g, "M7.4-21L17-21L15.6-13.6L8.8-13.6Z", wash(ink.wood, 0.5), 0.55);
      draw(g, "M8-18.6L16.4-18.6M8.4-16L16-16M10.6-21L11-13.6M13.8-21L13.6-13.6", 0.35);
      // Shopping: a loaf and something green.
      form(g, "M9-21L10-28C10.4-29.4 12-29.4 12-28L12.4-21Z", wash(ink.wood, 0.72), 0.45);
      draw(g, "M10-26.4l1.8-.6M10-24l2-.6", 0.4);
      for (const [dx, dy] of [[13.6, -25], [15, -26], [16, -23.6]]) draw(g, `M14.4-21L${dx} ${dy}`, 1.3, wash(ink.leaf, 0.9));
      if (on) for (let i = 0; i < 2; i++) draw(g, `M-19 ${-12 + i * 6}l-${4 + ((since * 14 + i * 3) % 5)} 0`, 0.7, `rgba(${ink.cloud},${on})`);
    });
  const fan = (g: Pen, x: number, on: number, since: number) =>
    at(g, x, 0.4, 1, () => {
      form(g, "M-7 0C-7-2.4-3-3-1.4-3.4L1.4-3.4C3-3 7-2.4 7 0Z", white, 0.6);
      draw(g, "M0-3L0-14", 2.2, white);
      draw(g, "M-1.1-3L-1.1-13M1.1-3L1.1-13", 0.45);
      disc(g, 0, -1.6, 0.9, wash(ink.red, 0.9), 0.3);
      at(g, 0, -20, 1, () => {
        disc(g, 0, 0, 11, light ? "rgba(255,255,255,.75)" : "rgba(200,210,240,.12)", 0.7);
        for (let i = 0; i < 3; i++) at(g, 0, 0, 1, () => form(g, "M0-1C-5-3-6-8-2-9.4C2-9.4 3-4 0-1Z", wash(ink.teal, 0.6), 0.45), (i / 3) * TAU + since * (4 + on * 9) * on);
        for (let i = 0; i < 12; i++) at(g, 0, 0, 1, () => draw(g, "M0-2.6L0-11", 0.3), (i / 12) * TAU);
        disc(g, 0, 0, 7, "rgba(0,0,0,0)", 0.35);
        disc(g, 0, 0, 2.6, white, 0.5);
      });
      // Streamers: still they hang, in the wind they fly.
      for (const [i, colour] of [ink.red, ink.yellow].entries()) {
        const [dy, w] = [i * 3, Math.sin(since * 11 + i) * 2.4 * on];
        draw(g, `M6 ${-19 + dy}C${(6 + 7 * on).toFixed(1)} ${(-13 + dy - 5 * on + w).toFixed(1)} ${(7 + 12 * on).toFixed(1)} ${(-9 + dy - 11 * on - w).toFixed(1)} ${(6.6 + 19 * on).toFixed(1)} ${(-6 + dy - 13 * on + w).toFixed(1)}`, 1.3, wash(colour, 0.95));
      }
      // Half a melon keeps cool in front of it.
      form(g, "M-19-7L-6-7C-6.6-1.6-10 0-12.5 0C-15 0-18.4-1.6-19-7Z", wash(ink.leaf, 0.9), 0.55);
      form(g, "M-17.8-7L-7.2-7C-7.8-3-10.4-1.6-12.5-1.6C-14.6-1.6-17.2-3-17.8-7Z", wash(ink.red, 0.72), 0.3);
      for (const [dx, dy] of [[-14.6, -5.4], [-12.4, -4], [-10.2, -5.4]]) disc(g, dx, dy, 0.55, dark, 0, 0.8);
    });
  const noodles = (g: Pen, x: number, on: number, since: number) =>
    at(g, x, 0.4, 1, () => {
      // Three minutes are a long time.
      form(g, "M-9-14L9-14L6.6 0L-6.6 0Z", white, 0.65);
      form(g, "M-8.4-10.6L8.4-10.6L7.4-4.4L-7.4-4.4Z", wash(ink.red, 0.8), 0);
      label(g, "sleep(180)", 0, -7.4, 2.7, "#fff");
      const lift = on * 0.5;
      at(g, 0, -14.4, 1, () => {
        g.translate(-9, 0);
        g.rotate(-lift);
        g.translate(9, 0);
        plate(g, -10, -1.6, 20, 1.8, 0.8, wash(ink.yellow, 0.7), 0.5);
        plate(g, -8, -3.4, 15, 1.7, 0.4, wash(ink.wood, 0.9), 0.4);
      });
      if (on) for (let i = 0; i < 3; i++) {
        const u = (since * 0.5 + i / 3) % 1;
        g.globalAlpha = on * Math.sin(Math.PI * u) * 0.8;
        draw(g, `M${-3 + i * 4} ${(-19 - u * 10).toFixed(1)}q-2.4-2.4 0-4.8t0-4.8`, 1.1, light ? tone(0.36, ink.line) : white);
        g.globalAlpha = 1;
      }
      // The clock that counts, and it is a hen.
      at(g, 16, 0, 1, () => {
        form(g, "M-6 0C-8-6-6-11-3-11C-2.6-14.6 3-14.6 3-10.6C6-9 7-4 5.4 0Z", white, 0.6);
        form(g, "M-2.4-13.6C-2.4-16-.6-16-.4-14.6C0-16.4 2-16 2-13.6Z", wash(ink.red, 0.95), 0.4);
        form(g, "M3-11.4L6-10.4L3-9.4Z", wash(ink.yellow, 1), 0.35);
        disc(g, 1.2, -11.6, 0.6, dark, 0);
        disc(g, -1, -4.4, 3.1, light ? "#fdf7e8" : dark, 0.45);
        at(g, -1, -4.4, 1, () => draw(g, "M0 0L0-2.4", 0.7, wash(ink.red, 1)), since * 1.6 * on);
      });
    });
  const plane = (g: Pen, x: number, y: number, s: number, turn = 0) =>
    at(g, x, y, s, () => (form(g, "M-10 3L11-3L-4 6Z", white, 0.5), form(g, "M11-3L-4 6L-3.4 10Z", tone(light ? 0.14 : 0.5, ink.line), 0.45), form(g, "M-10 3L11-3L-5.6 0Z", white, 0.5)), turn);
  const house = (c: Pen, x: number, y: number, w: number, h: number, roof: Rgb, seed: number, k = 1) => {
    const q = seeded(seed);
    const own = tone((light ? 0.4 : 0.36) * k, ink.wall);
    plate(c, x, y - h, w, h + 6, 0, own, 0.45);
    form(c, `M${x - 2.4} ${y - h + 0.6}L${x + w * 0.24} ${y - h - w * 0.3}L${x + w * 0.8} ${y - h - w * 0.3}L${x + w + 2.4} ${y - h + 0.6}Z`, tone((light ? 0.6 : 0.5) * k, roof), 0.45);
    for (let u = x + 1; u < x + w; u += 3) draw(c, `M${u.toFixed(1)} ${y - h}l${((x + w / 2 - u) * 0.36).toFixed(1)} ${(-w * 0.29).toFixed(1)}`, 0.22);
    for (let i = 0; i < Math.floor(w / 7); i++) for (let v = 0; v < Math.floor(h / 8); v++) if (q() < 0.8) {
      const [left, top] = [x + 2.6 + i * 7, y - h + 3 + v * 8];
      // Somebody is always out, or asleep already.
      const isHome = q() < 0.7 && isLit(left + v * 3);
      if (isHome && light) glow(c, left + 1.9, top + 1.8, 7, EVENING_LAMP, 0.5);
      plate(c, left, top, 3.8, 3.6, 0.2, isHome ? (light ? "#ffcf66" : pane) : light ? pane : tone(0.3, ink.roof), 0.35);
    }
  };
  /** An old house of one floor: doors that slide, a porch, and a roof of tiles. Its feet at x, 0; 92 wide and 49 high. */
  const oldHouse = (g: Pen, x: number) => {
    plate(g, x - 34, -27, 68, 27, 0, tone(light ? 0.36 : 0.4, ink.wall), 0.6);
    for (const dx of [-29, -15, 5, 19]) {
      plate(g, x + dx, -21, 12, 17, 0.4, light ? tone(0.24, ink.sky) : `rgba(${ink.lamp},.86)`, 0.5);
      draw(g, `M${x + dx + 6} -21l0 17M${x + dx} -13l12 0`, 0.35);
    }
    plate(g, x - 40, -4, 80, 2.4, 0.4, wash(ink.wood, 0.8), 0.5);
    for (const dx of [-37, 36]) plate(g, x + dx - 1, -27, 2.4, 27, 0.2, wash(ink.wood, 0.9), 0.4);
    form(g, `M${x - 46} -26L${x - 26} -47L${x + 26} -47L${x + 46} -26Z`, wash(ink.roof, 0.7), 0.65);
    for (let u = -42; u < 44; u += 5) draw(g, `M${x + u} -26L${(x + u * 0.58).toFixed(1)} -47`, 0.35);
    for (const up of [5, 10, 15]) draw(g, `M${x - 46 + up * 0.95} ${-26 - up}L${x + 46 - up * 0.95} ${-26 - up}`, 0.3);
    plate(g, x - 28, -49, 56, 3, 1, wash(ink.roof, 0.9), 0.5);
  };
  const tree = (c: Pen, x: number, y: number, r: number, seed: number, k = 0.5) => {
    const q = seeded(seed);
    for (const [amount, n, share] of [[k * (light ? 1.24 : 0.8), 14, 1], [k, 12, 0.84], [k * (light ? 0.74 : 1.24), 7, 0.56]] as const) {
      c.fillStyle = tone(amount, ink.leaf);
      for (let i = 0; i < n; i++) {
        const [a, d] = [q() * TAU, Math.sqrt(q()) * r * 0.62 * share];
        c.beginPath();
        c.arc(x + Math.cos(a) * d * 1.2 - (1 - share) * r * 0.2, y - r * 0.7 + Math.sin(a) * d * 0.8 - (1 - share) * r * 0.4, r * 0.34 * (0.7 + q() * 0.5), 0, TAU);
        c.fill();
      }
    }
  };
  const signalPost = (g: Pen, x: number, y: number, s: number, blink: number) =>
    at(g, x, y, s, () => {
      plate(g, -1.4, -40, 2.8, 40, 0.5, white, 0.5);
      for (let v = -34; v < -2; v += 8) plate(g, -1.4, v, 2.8, 4, 0, dark, 0);
      for (const a of [-0.7, 0.7]) at(g, 0, -40, 1, () => {
        plate(g, -9, -1.8, 18, 3.6, 0.4, wash(ink.yellow, 0.95), 0.5);
        for (const u of [-6, 3]) plate(g, u, -1.8, 3, 3.6, 0, dark, 0);
      }, a);
      plate(g, -7, -30, 14, 6.4, 3, dark, 0.5);
      lamp(g, -3.4, -26.8, 2.1, ink.red, blink > 0 ? 1 : 0.12, 12);
      lamp(g, 3.4, -26.8, 2.1, ink.red, blink < 0 ? 1 : 0.12, 12);
    });
  const person = (g: Pen, x: number, y: number, s: number, top: Rgb, low: Rgb, hair: string, bag?: Rgb) =>
    at(g, x, y, s, () => {
      draw(g, "M-1.4-7L-1.4 0M1.4-7L1.4 0", 1.5, light ? "#f0cba8" : "#c9a48a");
      draw(g, "M-1.4-1L-1.4 0M1.4-1L1.4 0", 2.2, dark);
      form(g, "M-3.8-5L-2.6-10L2.6-10L3.8-5Z", wash(low, 0.8), 0.4);
      form(g, "M-3.2-9C-3.6-14-2.4-15.4 0-15.4C2.4-15.4 3.6-14 3.2-9Z", wash(top, 0.7), 0.45);
      disc(g, 0, -18, 2.8, light ? "#f0cba8" : "#c9a48a", 0.4);
      form(g, "M-3.2-17C-3.8-22 3.8-22 3.2-17C2.6-15.6-2.6-15.6-3.2-17Z", hair, 0.4);
      if (bag) (plate(g, -2.8, -14.4, 5.6, 5.8, 1.2, wash(bag, 0.86), 0.45), draw(g, "M-2.8-11.4L2.8-11.4", 0.4));
    });
  /** Somebody on the bicycle, in the bicycle's own units: a grown person beside it stands about 34 high. `rolled` is how far they have come. */
  const rider = (g: Pen, x: number, y: number, s: number, top: Rgb, low: Rgb, hair: string, rolled = 0) =>
    at(g, x, y, s, () => {
      const skin = light ? "#f0cba8" : "#c9a48a";
      // Traced by hand: an outline that changes in every frame must not be kept.
      const trace = (ink: string, width: number, ...points: readonly number[]) => {
        g.strokeStyle = ink;
        g.lineWidth = width;
        g.beginPath();
        for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
        g.stroke();
      };
      // The feet go round the crank once while the wheels go round twice, and a knee goes up and down with its foot.
      const leg = (side: 1 | -1, tint: string) => {
        const [across, down] = [Math.cos(rolled / 13.2), Math.sin(rolled / 13.2)];
        const [fx, fy] = [-0.9 + side * (1.5 * across - 3 * down), -7 + side * (3 * across + 1.5 * down)];
        const low = (fy + 10) / 6;
        const limb = [-4.6, -21.6, 1.6 + low * 2, -18.6 + low * 3.2, fx, fy];
        trace(line, 3.4, ...limb);
        trace(tint, 2.5, ...limb);
        trace(dark, 2.2, fx - 1, fy, fx + 3, fy);
      };
      leg(-1, tone(light ? 0.5 : 0.4, low));
      bicycle(g, 0, 0, 1, 0, 0, rolled / 6.6);
      leg(1, wash(low, 0.9));
      form(g, "M-8-21C-8.4-28-5-33.6-.8-33.4C2.4-33.2 2.6-29 .8-25C0-23-1-21.4-1.4-20.4Z", wash(top, 0.8), 0.6);
      draw(g, "M-.6-31.4C1.4-27.4 4-24.6 8-22", 3, line);
      draw(g, "M-.6-31.4C1.4-27.4 4-24.6 8-22", 2.1, wash(top, 1));
      disc(g, 8.4, -21.8, 1.3, skin, 0.4);
      disc(g, 1.6, -37.4, 4.2, skin, 0.5);
      form(g, "M5.4-39.4C4.6-43.6-3.6-43.8-3.2-37.4C-3-34.8-1.4-33.6-.2-34C-.4-37 1.6-39.4 5.4-39.4Z", hair, 0.45);
    });
  const leafy = (g: Pen, x: number, y: number, r: number, turn: number) => at(g, x, y, r / 5, () => form(g, "M0 0C-4-1-6-4-4-7C-2-7-1-6 0-5C1-6 2-7 4-7C6-4 4-1 0 0Z", tone(light ? 0.62 : 0.54, ink.leaf), 0.35), turn);
  const bloom = (g: Pen, x: number, y: number, r: number, colour: Rgb) => {
    disc(g, x, y, r, wash(colour, 0.72), 0.45);
    for (let i = 0; i < 5; i++) at(g, x, y, 1, () => draw(g, `M0 ${-r * 0.3}L0 ${-r * 0.96}`, 0.6, light ? "#fff" : white), (i / 5) * TAU);
    disc(g, x, y, r * 0.34, white, 0);
    disc(g, x, y, r * 0.14, wash(ink.yellow, 1), 0);
  };
  const sunflower = (g: Pen, x: number, y: number, h: number, lean: number, leaf = 6) => {
    draw(g, `M${x} ${y}Q${x} ${y - h * 0.6} ${x + lean} ${y - h}`, 1.5, tone(light ? 0.7 : 0.6, ink.leaf));
    leafy(g, x + lean * 0.2, y - h * 0.34, leaf, 1.3);
    leafy(g, x + lean * 0.36, y - h * 0.52, leaf * 0.9, -1.3);
    at(g, x + lean, y - h, h / 36, () => {
      for (let i = 0; i < 14; i++) at(g, 0, 0, 1, () => form(g, "M0-3C-2-5-1.4-8.6 0-10C1.4-8.6 2-5 0-3Z", wash(ink.yellow, 0.92), 0.35), (i / 14) * TAU);
      disc(g, 0, 0, 4.4, wash(ink.wood, 1), 0.5);
      for (let i = 0; i < 9; i++) disc(g, Math.cos(i * 2.4) * Math.sqrt(i) * 1.2, Math.sin(i * 2.4) * Math.sqrt(i) * 1.2, 0.4, dark, 0);
    });
  };
  const riceBall = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      form(g, "M-6.6-1C-7.4-3-2-11 0-11C2-11 7.4-3 6.6-1C6-.2-6-.2-6.6-1Z", white, 0.55);
      form(g, "M-2.8-4.6L2.8-4.6L3-.3L-3-.3Z", dark, 0.3);
    });
  /** A slice of watermelon on its rind, 15 wide and 11 high. */
  const melon = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      form(g, "M0-11.4L7.6-3C4 .8-4 .8-7.6-3Z", wash(ink.leaf, 1), 0.6);
      form(g, "M0-11.4L6.6-4C3.4-.9-3.4-.9-6.6-4Z", white, 0);
      form(g, "M0-11.4L5.8-4.9C3-2.2-3-2.2-5.8-4.9Z", wash(ink.red, 1), 0);
      for (const [dx, dy] of [[0, -8], [-2.2, -5], [2.2, -5]]) disc(g, dx, dy, 0.7, dark, 0, 1);
    });
  return { ink, pens, white, dark, pane, bird, cat, vending, bicycle, rider, fan, noodles, plane, house, oldHouse, tree, signalPost, person, leafy, bloom, sunflower, riceBall, melon };
}
export type SliceThings = ReturnType<typeof sliceThings>;
