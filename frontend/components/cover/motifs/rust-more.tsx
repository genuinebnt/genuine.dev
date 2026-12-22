import { range, type MotifDraw } from "./draw";
import { Script, blip, during, staysFrom } from "./script";
import { arrow, beat, box, disc, glow, line, outline, pop, spread, swell, until, way } from "./story";

/** Locals are dropped in the opposite order from their declaration: the last one declared goes first. */
export const rustDropOrder: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const count = int(4, 5);
  const xs = spread(count, 24, 216);
  const width = 176 / count;
  const declared = (i: number) => beat(i, count, 0.06, 0.34);
  const dropped = (i: number) => beat(count - 1 - i, count, 0.52, 0.86);
  return (
    <>
      {script.sheet()}
      {line(xs[0] - width / 2, 42, xs[count - 1] + width / 2, 42, { cls: "ln faint" })}
      {xs.map((x, i) => box(x - width / 2, 52, width, 34, { key: `slot${i}`, cls: "fl dashbox" }))}
      {xs.map((x, i) => box(x - width / 2, 52, width, 34, { key: i, cls: "fl lit", play: script.play([{ at: 0, o: 0 }, { at: declared(i) - 0.02, o: 0, sx: 0.4, sy: 0.4 }, { at: declared(i), o: 1, sx: 1.12, sy: 1.12 }, { at: declared(i) + 0.03, o: 1 }, { at: dropped(i), o: 1 }, { at: dropped(i) + 0.03, o: 0, sx: 0.6, sy: 0.2 }], { rest: 0.4 }) }))}
      {xs.map((x, i) => disc(x, 104, 4, { key: i, cls: "hot", play: script.play(glow(dropped(i), dropped(i) + 0.07), { rest: 0.1 }) }))}
      {arrow(xs[count - 1], 40, 0, { play: script.play(during(0.5, 0.88, 0.02), { rest: 0.1 }) })}
    </>
  );
};

/** Each clone of an Arc adds one to a shared count; the value is freed only when the last handle is dropped. */
export const rustArcCount: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const spots = [[36, 40], [36, 110], [204, 40], [204, 110]];
  const born = (i: number) => 0.1 + i * 0.1;
  const gone = (i: number) => 0.52 + [0.1, 0.06, 0.0, 0.14][i] * 1.2;
  const lastGone = Math.max(...spots.map((_, i) => gone(i)));
  return (
    <>
      {script.sheet()}
      {spots.map(([x, y], i) => line(x + (x < 120 ? 14 : -14), y, 120, 75, { key: i, play: script.play(during(born(i), gone(i), 0.02), { rest: 0.3 }) }))}
      {box(92, 58, 56, 34, { cls: "fl dashbox" })}
      {box(92, 58, 56, 34, { cls: "fl lit", play: script.play(during(0, lastGone + 0.01, 0.03), { rest: 0.3 }) })}
      {spots.map(([x, y], i) => box(x - 14, y - 9, 28, 18, { key: i, play: script.play(during(born(i), gone(i), 0.02), { rest: 0.3 }) }))}
      {spots.map((_, i) => disc(102 + i * 12, 46, 3.6, { key: i, cls: "hot", play: script.play(during(born(i), gone(i), 0.02), { rest: 0.3 }) }))}
    </>
  );
};

/** RefCell checks borrows while the program runs: a second mutable borrow collides with the first and panics. */
export const rustRefCell: MotifDraw = ({ float }) => {
  const script = new Script(float(8, 11));
  return (
    <>
      {script.sheet()}
      {box(88, 56, 64, 38, { cls: "fl lit", play: script.play([{ at: 0, o: 1 }, { at: 0.54, o: 1 }, { at: 0.57, o: 1, x: -3 }, { at: 0.6, o: 1, x: 3 }, { at: 0.63, o: 1, x: -2 }, { at: 0.66, o: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }]) })}
      {disc(142, 62, 4, { cls: "hot", play: script.play(glow(0.2, 0.56), { rest: 0.3 }) })}
      {disc(30, 40, 6, { cls: "hot", play: script.play(way([[30, 40, 0.06], [84, 66, 0.2], [84, 66, 0.52]], 0.56)) })}
      {disc(210, 40, 6, { cls: "fl", play: script.play(way([[210, 40, 0.42], [158, 66, 0.55], [200, 36, 0.72]], 0.78)) })}
      {disc(152, 74, 11, { cls: "hot", play: script.play([{ at: 0, o: 0, sx: 0.2, sy: 0.2 }, { at: 0.54, o: 0, sx: 0.2, sy: 0.2 }, { at: 0.58, o: 0.9, sx: 1.1, sy: 1.1 }, { at: 0.68, o: 0, sx: 1.8, sy: 1.8 }], { rest: 0.1 }) })}
    </>
  );
};

/** A Box keeps a small pointer on the stack and the value on the heap; moving the Box copies only the pointer. */
export const rustBoxHeap: MotifDraw = ({ float }) => {
  const script = new Script(float(9, 12));
  return (
    <>
      {script.sheet()}
      {box(24, 34, 34, 28, { cls: "fl" })}
      {box(24, 88, 34, 28, { cls: "fl" })}
      {box(24, 34, 34, 28, { cls: "fl lit", play: script.play(until(0.42), { rest: 0.2 }) })}
      {box(24, 88, 34, 28, { cls: "fl lit", play: script.play(staysFrom(0.5), { rest: 0.8 }) })}
      {box(150, 52, 62, 46, { cls: "fl dashbox" })}
      {box(160, 62, 42, 26, { cls: "fl lit" })}
      {line(58, 48, 160, 75, { play: script.play(until(0.42), { rest: 0.2 }) })}
      {line(58, 102, 160, 75, { play: script.play(staysFrom(0.5), { rest: 0.8 }) })}
      {disc(41, 48, 5, { cls: "hot", play: script.play(way([[41, 48, 0.06], [41, 48, 0.28], [41, 102, 0.46]], 0.56)) })}
      {disc(41, 102, 5, { cls: "hot", play: script.play(staysFrom(0.52), { rest: 0.8 }) })}
    </>
  );
};

/** A string is bytes, and a character can take one to four of them: a slice may only start and end between characters. */
export const rustStringUtf8: MotifDraw = ({ pick }) => {
  const script = new Script(10);
  const widths = pick([[1, 2, 4], [2, 1, 4], [1, 4, 2]]);
  const total = widths.reduce((sum, w) => sum + w, 0);
  const pitch = 24;
  const left = (240 - total * pitch) / 2;
  const edges = widths.reduce<number[]>((all, w) => [...all, all[all.length - 1] + w], [0]);
  const at = (byte: number) => left + byte * pitch;
  const stops = [0, ...edges.slice(1), widths[0] + 1];
  const times = stops.map((_, i) => beat(i, stops.length, 0.1, 0.86));
  return (
    <>
      {script.sheet()}
      {range(total).map((byte) => box(at(byte) + 1, 62, pitch - 2, 28, { key: byte }))}
      {widths.map((w, i) => box(at(edges[i]) + 1, 96, w * pitch - 2, 8, { key: i, cls: "band" }))}
      {arrow(at(0), 56, 0, { play: script.play(way(stops.map((byte, i): [number, number, number] => [at(byte), 56, times[i]])), { rest: 0.5 }) })}
      {line(at(stops[stops.length - 1]), 36, at(stops[stops.length - 1]), 90, { cls: "ln dash", play: script.play(glow(times[stops.length - 1] - 0.02, times[stops.length - 1] + 0.08), { rest: 0.1 }) })}
      {disc(at(stops[stops.length - 1]), 32, 5, { cls: "hot", play: script.play(blip(times[stops.length - 1] - 0.02, 0.1), { rest: 0.1 }) })}
    </>
  );
};

/** Two slices are windows onto one array: moving or resizing a window never copies the elements. */
export const rustSliceView: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const count = 10;
  const pitch = 19;
  const left = (240 - count * pitch) / 2;
  const x = (i: number) => left + i * pitch;
  const start = int(0, 2);
  const [leaves, arrives] = [0.25, 0.55];
  // A cell lights up while the upper window is over it: the window moves, the cells stay.
  const passes = (cell: number) => leaves + ((arrives - leaves) * cell) / 4;
  return (
    <>
      {script.sheet()}
      {range(count).map((i) => box(x(i) + 1, 62, pitch - 2, 26, { key: i }))}
      {range(8).map((cell) => box(x(start + cell) + 1, 62, pitch - 2, 26, { key: `lit${cell}`, cls: "fl lit", play: script.play(during(cell < 4 ? 0.04 : passes(cell - 4) + 0.03, cell < 4 ? passes(cell) + 0.03 : 0.93), { rest: 0.9 }) }))}
      {box(x(start) - 2, 28, 4 * pitch + 4, 28, { cls: "fl dashbox", play: script.play(way([[x(start) - 2, 28, 0.06], [x(start) - 2, 28, leaves], [x(start + 4) - 2, 28, arrives]])) })}
      {box(x(count - 5) - 2, 94, 4 * pitch + 4, 28, { cls: "fl dashbox", play: script.play(way([[x(count - 5) - 2, 94, 0.06], [x(count - 5) - 2, 94, 0.25], [x(start + 1) - 2, 94, 0.6]])) })}
    </>
  );
};

/** Iterator adapters are lazy: each item travels the whole chain on its own before the next one starts. */
export const rustIteratorChain: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const items = int(5, 6);
  const keep = range(items).map(() => int(0, 2) > 0);
  let kept = 0;
  return (
    <>
      {script.sheet()}
      {box(66, 54, 34, 42)}
      {box(116, 54, 34, 42)}
      {box(172, 40, 40, 70, { cls: "fl lit" })}
      {range(items).map((i) => {
        const t = beat(i, items, 0.06, 0.8);
        const d = 0.8 / items;
        const route = [[22, 75, t], [83, 75, t + d * 0.3], [133, 75, t + d * 0.6]] as [number, number, number][];
        if (keep[i]) route.push([192, 100 - kept++ * 11, t + d * 0.95]);
        else route.push([133, 118, t + d * 0.8]);
        return disc(22, 75, 4.2, { key: i, cls: "hot", play: script.play(way(route, keep[i] ? undefined : t + d * 0.85)) });
      })}
    </>
  );
};

/** A match walks its arms top to bottom and the value settles in the first one whose pattern fits. */
export const rustEnumMatch: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const shapes = [0, 1, 2, 3];
  const winner = int(1, 3);
  const xs = spread(4, 24, 216);
  const glyph = (kind: number, x: number, y: number, cls: string, play?: ReturnType<Script["play"]>) =>
    kind === 0 ? disc(x, y, 7, { cls, play }) : kind === 1 ? box(x - 7, y - 7, 14, 14, { cls, play }) : kind === 2 ? outline(`M${x} ${y - 8} L${x + 8} ${y + 7} L${x - 8} ${y + 7} Z`, { cls: `${cls} fl`, play }) : outline(`M${x} ${y - 9} L${x + 8} ${y} L${x} ${y + 9} L${x - 8} ${y} Z`, { cls: `${cls} fl`, play });
  return (
    <>
      {script.sheet()}
      {xs.map((x, i) => <g key={i}>{box(x - 22, 78, 44, 40)}{glyph(shapes[i], x, 98, "fl")}</g>)}
      {shapes.slice(0, winner + 1).map((_, i) => box(xs[i] - 22, 78, 44, 40, { key: i, cls: i === winner ? "fl lit" : "band", play: script.play(glow(beat(i, winner + 1, 0.2, 0.55), i === winner ? 0.9 : beat(i, winner + 1, 0.2, 0.55) + 0.1), { rest: 0.8 }) }))}
      {glyph(shapes[winner], xs[winner], 36, "hot", script.play(way([[xs[winner], 36, 0.06], [xs[winner], 40, 0.2], [xs[winner], 98, 0.65]], 0.9)))}
    </>
  );
};

/** The ? operator hands an error straight back to the caller: the value leaves the pipeline at the failing step. */
export const rustTryOperator: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const steps = 4;
  const xs = spread(steps, 36, 204);
  const failing = int(1, 2);
  return (
    <>
      {script.sheet()}
      {line(20, 52, 220, 52, { cls: "ln faint" })}
      {line(xs[failing], 52, xs[failing], 108, { cls: "ln dash" })}
      {line(xs[failing], 108, 220, 108, { cls: "ln dash" })}
      {xs.map((x, i) => box(x - 17, 38, 34, 28, { key: i, cls: i < failing ? "fl lit" : i === failing ? "fl" : "fl dashbox" }))}
      {box(xs[failing] - 17, 38, 34, 28, { cls: "band", play: script.play(glow(0.34, 0.5), { rest: 0.1 }) })}
      {disc(20, 52, 5, { cls: "hot", play: script.play(way([[20, 52, 0.06], ...xs.slice(0, failing + 1).map((x, i): [number, number, number] => [x, 52, 0.12 + i * 0.12]), [xs[failing], 108, 0.58], [220, 108, 0.84]], 0.9)) })}
    </>
  );
};

/** Pinning a value that points into itself forbids moving it; unpinned, a move leaves the pointer aimed at the old spot. */
export const rustPin: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const selfPointer = (x: number, y: number) => `M${x + 40} ${y + 6} Q${x + 24} ${y - 22} ${x + 8} ${y + 3}`;
  return (
    <>
      {script.sheet()}
      {box(30, 28, 70, 28, { cls: "fl dashbox", play: script.play(staysFrom(0.5), { rest: 0.9 }) })}
      {line(46, 42, 150, 42, { cls: "ln dash hot", play: script.play(staysFrom(0.5), { rest: 0.9 }) })}
      <g className="a-s" {...script.play(way([[30, 28, 0.04], [30, 28, 0.3], [130, 28, 0.46]]))}>
        {box(30, 28, 70, 28, { cls: "fl lit" })}
        {disc(40, 42, 3, { cls: "hot" })}
        {outline(selfPointer(30, 42), { cls: "ln" })}
      </g>
      <g className="a-s" {...script.play(way([[30, 92, 0.04], [30, 92, 0.3], [52, 92, 0.36], [30, 92, 0.42], [52, 92, 0.48], [30, 92, 0.54]]))}>
        {box(30, 92, 70, 28, { cls: "fl lit" })}
        {disc(40, 106, 3, { cls: "hot" })}
        {outline(selfPointer(30, 106), { cls: "ln" })}
      </g>
      {disc(190, 106, 6, { cls: "hot", play: script.play(pop(0.28)) })}
      {line(190, 106, 104, 106, { cls: "ln dash", play: script.play(staysFrom(0.28)) })}
    </>
  );
};

/** One generic function is compiled into a separate, specialised copy for each concrete type it is used with. */
export const rustMonomorph: MotifDraw = ({ float }) => {
  const script = new Script(float(9, 12));
  const ys = [38, 75, 112];
  const glyph = (kind: number, x: number, y: number, cls: string, play?: ReturnType<Script["play"]>) =>
    kind === 0 ? disc(x, y, 7, { cls, play }) : kind === 1 ? box(x - 7, y - 7, 14, 14, { cls, play }) : outline(`M${x} ${y - 8} L${x + 8} ${y + 7} L${x - 8} ${y + 7} Z`, { cls: `${cls} fl`, play });
  return (
    <>
      {script.sheet()}
      {box(28, 50, 56, 50, { cls: "fl dashbox" })}
      {disc(56, 75, 9, { cls: "ln dash" })}
      {ys.map((y, i) => line(84, 75, 142, y, { key: i, play: script.play(staysFrom(beat(i, 3, 0.15, 0.6) - 0.04)) }))}
      {ys.map((y, i) => <g key={i}>{box(142, y - 15, 66, 30, { cls: "fl", play: script.play(pop(beat(i, 3, 0.15, 0.6))) })}{glyph(i, 175, y, "hot", script.play(pop(beat(i, 3, 0.15, 0.6) + 0.04)))}</g>)}
    </>
  );
};

/** Cargo features switch optional parts of a crate on: each flipped switch brings its modules into the build. */
export const rustCargoFeatures: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const switches = [40, 75, 110];
  const when = [0.22, 0.46, 0.7];
  const modules = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]];
  return (
    <>
      {script.sheet()}
      {switches.map((y, i) => <g key={i}>{box(28, y - 9, 36, 18, { cls: "fl" })}{box(28, y - 9, 36, 18, { cls: "band", play: script.play(staysFrom(when[i]), { rest: 0.9 }) })}{disc(37, y, 6, { cls: "hot", play: script.play(way([[37, y, 0.04], [37, y, when[i] - 0.03], [55, y, when[i]]])) })}</g>)}
      {modules.map(([group, col], i) => <g key={i}>{line(64, switches[group], 108 + col * 54, switches[group], { cls: "ln faint" })}{box(108 + col * 54, switches[group] - 12, 44, 24, { cls: "fl dashbox" })}{box(108 + col * 54, switches[group] - 12, 44, 24, { cls: "fl lit", play: script.play(pop(when[group] + 0.04 + col * 0.04), { rest: 0.9 }) })}</g>)}
    </>
  );
};

/** Two crates that want the same dependency at compatible versions end up sharing one copy of it. */
export const rustCrateGraph: MotifDraw = ({ float }) => {
  const script = new Script(float(9, 12));
  const meet = 0.52;
  return (
    <>
      {script.sheet()}
      {line(120, 38, 80, 70)}
      {line(120, 38, 160, 70)}
      {line(80, 70, 94, 108, { play: script.play(until(meet)) })}
      {line(160, 70, 146, 108, { play: script.play(until(meet)) })}
      {line(80, 70, 120, 108, { play: script.play(staysFrom(meet + 0.04)) })}
      {line(160, 70, 120, 108, { play: script.play(staysFrom(meet + 0.04)) })}
      {disc(120, 38, 11, { cls: "fl lit" })}
      {disc(80, 70, 10)}
      {disc(160, 70, 10)}
      {disc(94, 108, 9, { cls: "fl", play: script.play(way([[94, 108, 0.05], [94, 108, meet - 0.1], [120, 108, meet]], meet + 0.03)) })}
      {disc(146, 108, 9, { cls: "fl", play: script.play(way([[146, 108, 0.05], [146, 108, meet - 0.1], [120, 108, meet]], meet + 0.03)) })}
      {disc(120, 108, 10, { cls: "fl lit", play: script.play([{ at: 0, o: 0 }, { at: meet - 0.02, o: 0 }, { at: meet + 0.02, o: 1, sx: 1.3, sy: 1.3 }, { at: meet + 0.08, o: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }], { rest: 0.9 }) })}
    </>
  );
};

/** A borrow lasts until its last use, not the end of the scope: afterwards the value is free to be changed again. */
export const rustNll: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const rows = 8;
  const y = (i: number) => 28 + i * 13;
  const from = int(1, 2);
  const to = from + int(2, 3);
  const mutate = to + 1 + int(0, 1);
  const time = (i: number) => beat(i, rows, 0.06, 0.88);
  return (
    <>
      {script.sheet()}
      {line(44, y(from), 44, y(rows - 1), { cls: "ln faint" })}
      {range(rows).map((i) => box(56, y(i) - 4, 40 + ((i * 37) % 70), 8, { key: i, cls: i === mutate ? "fl" : "fl dashbox" }))}
      {box(56, y(mutate) - 4, 40 + ((mutate * 37) % 70), 8, { cls: "fl lit", play: script.play(glow(time(mutate), 0.93), { rest: 0.9 }) })}
      {range(to - from + 1).map((k) => box(52, y(from + k) - 7, 130, 14, { key: k, cls: "band", play: script.play(during(time(from + k), time(to) + 0.03, 0.02), { rest: 0.3 }) }))}
      {disc(32, y(0), 4, { cls: "hot", play: script.play(way(range(rows).map((i): [number, number, number] => [32, y(i), time(i)]))) })}
    </>
  );
};

/** Calling a function pushes a frame and returning pops it; the stack grows to the deepest call and unwinds in order. */
export const rustCallStack: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const depth = int(4, 5);
  const frame = 18;
  const bottom = 118;
  const pushed = (i: number) => beat(i, depth, 0.06, 0.46);
  const popped = (i: number) => beat(depth - 1 - i, depth, 0.52, 0.9);
  return (
    <>
      {script.sheet()}
      {line(70, bottom + 4, 170, bottom + 4)}
      {range(depth).map((i) => box(76 + i * 3, bottom - (i + 1) * frame, 88 - i * 6, frame - 3, { key: i, cls: i === depth - 1 ? "fl lit" : "fl", play: script.play([{ at: 0, o: 0, x: 40 }, { at: pushed(i) - 0.02, o: 0, x: 40 }, { at: pushed(i), o: 1 }, { at: popped(i), o: 1 }, { at: popped(i) + 0.03, o: 0, x: 40 }], { rest: 0.4 }) }))}
      {disc(184, bottom - frame + (frame - 3) / 2, 4, { cls: "hot", play: script.play(way([...range(depth).map((i): [number, number, number] => [184, bottom - (i + 1) * frame + (frame - 3) / 2, pushed(i)]), ...range(depth).map((i): [number, number, number] => [184, bottom - (depth - i) * frame + (frame - 3) / 2, popped(i)])]), { rest: 0.3 }) })}
    </>
  );
};

/** A parked task is woken by its event: the waker tells the executor to poll again, and this time it finishes. */
export const rustWaker: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  return (
    <>
      {script.sheet()}
      {box(24, 52, 54, 46, { cls: "fl lit" })}
      {box(112, 58, 48, 34, { cls: "fl" })}
      {box(112, 58, 48, 34, { cls: "fl lit", play: script.play([{ at: 0, o: 0 }, { at: 0.12, o: 0 }, { at: 0.16, o: 1 }, { at: 0.26, o: 1 }, { at: 0.3, o: 0 }, { at: 0.7, o: 0 }, { at: 0.74, o: 1 }, { at: 0.9, o: 1 }, { at: 0.94, o: 0 }], { rest: 0.8 }) })}
      {disc(206, 38, 8, { cls: "fl" })}
      {disc(206, 38, 8, { cls: "hot", play: script.play(blip(0.46, 0.1), { rest: 0.2 }) })}
      {disc(206, 38, 8, { cls: "ln", play: script.play([{ at: 0, o: 0, sx: 0.5, sy: 0.5 }, { at: 0.46, o: 0.9, sx: 0.5, sy: 0.5 }, { at: 0.62, o: 0, sx: 2.6, sy: 2.6 }], { rest: 0.1 }) })}
      {outline("M198 40 Q130 16 82 52", { cls: "ln dash", play: script.play(glow(0.5, 0.66), { rest: 0.4 }) })}
      {disc(80, 75, 4.5, { cls: "hot", play: script.play(way([[80, 75, 0.14], [112, 75, 0.2], [80, 75, 0.3]], 0.31)) })}
      {disc(80, 75, 4.5, { cls: "hot", play: script.play(way([[80, 75, 0.7], [112, 75, 0.75]], 0.76)) })}
      {disc(160, 75, 5, { cls: "hot", play: script.play(way([[160, 75, 0.76], [214, 112, 0.9]])) })}
    </>
  );
};

/** Field order decides how many bytes of padding a struct carries; reordering the fields squeezes them out. */
export const rustReprLayout: MotifDraw = ({ float }) => {
  const script = new Script(float(9, 12));
  const pitch = 17;
  const left = (240 - 12 * pitch) / 2;
  const x = (i: number) => left + i * pitch;
  const y = 66;
  const move = 0.42;
  const slide = (from: number, to: number) => script.play(way([[x(from), y, 0.06], [x(from), y, move], [x(to), y, move + 0.14]]));
  return (
    <>
      {script.sheet()}
      {[1, 2, 3].map((p) => box(x(p) + 1, y, pitch - 2, 26, { key: p, cls: "fl dashbox", play: script.play(until(move + 0.05)) }))}
      {[9, 10, 11].map((p) => box(x(p) + 1, y, pitch - 2, 26, { key: p, cls: "fl dashbox", play: script.play(until(move + 0.05)) }))}
      {[6, 7].map((p) => box(x(p) + 1, y, pitch - 2, 26, { key: p, cls: "fl dashbox", play: script.play(staysFrom(move + 0.16)) }))}
      {box(x(0) + 1, y, pitch - 2, 26, { cls: "fl lit", play: slide(0, 4) })}
      {[4, 5, 6, 7].map((b, k) => box(x(b) + 1, y, pitch - 2, 26, { key: b, cls: "fl lit", play: slide(b, k) }))}
      {box(x(8) + 1, y, pitch - 2, 26, { cls: "fl lit", play: slide(8, 5) })}
      {line(x(0), 110, x(12) - 3, 110, { cls: "ln wide", play: script.play(until(move + 0.05)) })}
      {line(x(0), 110, x(8) - 3, 110, { cls: "ln wide", play: script.play(staysFrom(move + 0.16)) })}
    </>
  );
};

/** A trait bound is a gate checked at compile time: only types that implement the trait get through. */
export const rustTraitBounds: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const lanes = [42, 75, 108];
  const items = range(5).map((i) => ({ lane: lanes[i % 3], passes: int(0, 2) > 0, kind: i % 3 }));
  const glyph = (kind: number, x: number, y: number, cls: string, play?: ReturnType<Script["play"]>) =>
    kind === 0 ? disc(x, y, 7, { cls, play }) : kind === 1 ? box(x - 7, y - 7, 14, 14, { cls, play }) : outline(`M${x} ${y - 8} L${x + 8} ${y + 7} L${x - 8} ${y + 7} Z`, { cls: `${cls} fl`, play });
  return (
    <>
      {script.sheet()}
      {box(114, 24, 12, 102, { cls: "gate" })}
      {items.map(({ lane, passes, kind }, i) => {
        const t = beat(i, 5, 0.06, 0.74);
        const route: [number, number, number][] = passes ? [[26, lane, t], [104, lane, t + 0.1], [196, lane, t + 0.2]] : [[26, lane, t], [104, lane, t + 0.1], [88, lane + 26, t + 0.16]];
        return <g key={i}>{glyph(kind, 26, lane, passes ? "fl lit" : "fl", script.play(way(route, passes ? undefined : t + 0.18)))}{disc(26, lane, 2.5, { cls: "hot", play: passes ? script.play(way(route)) : script.play(way(route, t + 0.18)) })}</g>;
      })}
    </>
  );
};

/** A panic unwinds back through the callers, dropping what each one holds, until a catch point stops it. */
export const rustPanicUnwind: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const frames = 5;
  const xs = spread(frames, 24, 216);
  const catcher = int(0, 1);
  const hit = (i: number) => beat(frames - 1 - i, frames, 0.22, 0.72);
  return (
    <>
      {script.sheet()}
      {xs.map((x, i) => <g key={i}>{box(x - 16, 54, 32, 42, { cls: i === catcher ? "fl lit" : "fl" })}{disc(x, 75, 6, { cls: "hot", play: script.play(until(hit(i)), { rest: 0.1 }) })}</g>)}
      {line(xs[0] - 20, 108, xs[catcher] + 20, 108, { cls: "ln wide" })}
      {disc(xs[frames - 1], 38, 7, { cls: "hot", play: script.play(way([[xs[frames - 1], 38, 0.12], ...range(frames - catcher).map((k): [number, number, number] => [xs[frames - 1 - k], 38, hit(frames - 1 - k)])], hit(catcher) + 0.06)) })}
    </>
  );
};
