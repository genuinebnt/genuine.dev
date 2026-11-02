import { range, type MotifDraw } from "./draw";
import { Script, blip, during, staysFrom } from "./script";
import { beat, box, disc, glow, line, pop, spread, until, way, type Way } from "./story";

/** Changing one leaf changes every hash on the way up to the root, and nothing else in the tree. */
export const hashMerkleTree: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const leaves = 8;
  const xs = spread(leaves, 22, 218);
  const levels = [112, 86, 60, 34];
  const nodeX = (level: number, i: number): number => (level === 0 ? xs[i] : (nodeX(level - 1, i * 2) + nodeX(level - 1, i * 2 + 1)) / 2);
  const changed = int(0, leaves - 1);
  const pathAt = (level: number) => changed >> level;
  return (
    <>
      {script.sheet()}
      {range(4).flatMap((level) => range(leaves >> level).map((i) => level < 3 && line(nodeX(level, i), levels[level], nodeX(level + 1, i >> 1), levels[level + 1], { key: `${level}-${i}`, cls: "ln faint" })))}
      {range(4).flatMap((level) => range(leaves >> level).map((i) => box(nodeX(level, i) - 8, levels[level] - 7, 16, 14, { key: `${level}-${i}`, cls: level === 3 ? "fl lit" : "fl" })))}
      {range(4).map((level) => box(nodeX(level, pathAt(level)) - 8, levels[level] - 7, 16, 14, { key: level, cls: "fl lit", play: script.play(glow(0.2 + level * 0.14, 0.93), { rest: 0.9 }) }))}
      {range(4).map((level) => disc(nodeX(level, pathAt(level)), levels[level], 3.4, { key: level, cls: "hot", play: script.play(glow(0.2 + level * 0.14, 0.93), { rest: 0.9 }) }))}
    </>
  );
};

/** To prove one leaf belongs to the tree you only need the sibling hash at each level, a handful out of many. */
export const hashMerkleProof: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const leaves = 8;
  const ys = spread(leaves, 30, 120);
  const columns = [200, 150, 100, 44];
  const nodeY = (level: number, i: number): number => (level === 0 ? ys[i] : (nodeY(level - 1, i * 2) + nodeY(level - 1, i * 2 + 1)) / 2);
  const target = int(0, leaves - 1);
  return (
    <>
      {script.sheet()}
      {range(3).flatMap((level) => range(leaves >> level).map((i) => line(columns[level], nodeY(level, i), columns[level + 1], nodeY(level + 1, i >> 1), { key: `${level}-${i}`, cls: "ln faint" })))}
      {range(4).flatMap((level) => range(leaves >> level).map((i) => box(columns[level] - 9, nodeY(level, i) - 6, 18, 12, { key: `${level}-${i}` })))}
      {range(3).map((level) => box(columns[level] - 9, nodeY(level, (target >> level) ^ 1) - 6, 18, 12, { key: `s${level}`, cls: "fl lit", play: script.play(during(0.12 + level * 0.15, 0.93, 0.02), { rest: 0.9 }) }))}
      {disc(columns[0], nodeY(0, target), 4.5, { cls: "hot" })}
      {disc(columns[0], nodeY(0, target), 4.5, { cls: "hot", play: script.play(way(range(4).map((level): Way => [columns[level], nodeY(level, target >> level), 0.1 + level * 0.15]))) })}
    </>
  );
};

/** Each block stores the hash of the one before it, so altering an old block breaks every link after it. */
export const hashChain: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const count = 5;
  const xs = spread(count, 28, 212);
  const tampered = int(0, 2);
  const broken = (i: number) => 0.3 + (i - tampered) * 0.13;
  return (
    <>
      {script.sheet()}
      {range(count - 1).map((i) => line(xs[i] + 17, 75, xs[i + 1] - 17, 75, { key: i, cls: "ln wide", play: i < tampered ? undefined : script.play(until(broken(i + 1) - 0.03)) }))}
      {range(count - 1).filter((i) => i >= tampered).map((i) => line(xs[i] + 17, 75, xs[i + 1] - 17, 75, { key: `b${i}`, cls: "ln dash hot", play: script.play(staysFrom(broken(i + 1))) }))}
      {xs.map((x, i) => <g key={i}>{box(x - 17, 54, 34, 42, { cls: "fl" })}{box(x - 11, 60, 22, 14, { cls: "fl lit" })}{box(x - 11, 78, 22, 12, { cls: i >= tampered ? "fl dashbox" : "fl" })}</g>)}
      {xs.slice(tampered).map((x, k) => box(x - 17, 54, 34, 42, { key: k, cls: "band", play: script.play(glow(broken(tampered + k) - 0.02, 0.93), { rest: 0.9 }) }))}
      {disc(xs[tampered], 44, 5, { cls: "hot", play: script.play(glow(0.22, 0.93), { rest: 0.9 }) })}
    </>
  );
};

/** A second hash function decides the stride, so keys that collide at one slot still follow different probe paths. */
export const hashDoubleHashing: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const slots = 13;
  const pitch = 15;
  const left = (240 - slots * pitch) / 2;
  const x = (i: number) => left + i * pitch + pitch / 2;
  const home = int(0, 3);
  const stride = int(2, 4);
  const full = new Set([home, home + stride, ...range(3).map(() => int(4, slots - 1))].map((v) => v % slots));
  const landing = (() => {
    let at = home;
    while (full.has(at % slots)) at += stride;
    return at;
  })();
  const hops = Math.floor((landing - home) / stride) + 1;
  const route: Way[] = [];
  for (let k = 0; k < hops; k++) {
    const at = (home + k * stride) % slots;
    if (k > 0) route.push([(x(at) + x((home + (k - 1) * stride) % slots)) / 2, 40, beat(2 * k - 1, 2 * hops, 0.12, 0.8)]);
    route.push([x(at), 62, beat(2 * k, 2 * hops, 0.12, 0.8)]);
  }
  return (
    <>
      {script.sheet()}
      {range(slots).map((i) => box(x(i) - pitch / 2 + 1, 70, pitch - 2, 30, { key: i, cls: full.has(i) ? "fl lit" : "fl" }))}
      {disc(x(home), 62, 5, { cls: "hot", play: script.play(way(route)) })}
      {box(x(landing % slots) - pitch / 2 + 1, 70, pitch - 2, 30, { cls: "band", play: script.play(glow(0.84, 0.93), { rest: 0.9 }) })}
    </>
  );
};

/** A key that has probed further than the resident takes its slot, so the long probe distances even out. */
export const hashRobinHood: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const slots = 9;
  const pitch = 22;
  const left = (240 - slots * pitch) / 2;
  const x = (i: number) => left + i * pitch + pitch / 2;
  const start = int(1, 3);
  const length = 4;
  const bars = range(length).map(() => int(0, 1));
  const arrivalSlot = start + 1;
  return (
    <>
      {script.sheet()}
      {range(slots).map((i) => box(x(i) - pitch / 2 + 2, 60, pitch - 4, 28, { key: i, cls: "fl dashbox" }))}
      {range(length).map((k) => {
        const slot = start + k;
        const displaced = slot >= arrivalSlot;
        return <g key={k}>{disc(x(slot), 74, 7, { cls: "fl lit", play: displaced ? script.play(way([[x(slot), 74, 0.05], [x(slot), 74, 0.4 + k * 0.03], [x(slot + 1), 74, 0.5 + k * 0.03]])) : undefined })}{box(x(slot) - 4, 96, 8, 6 + bars[k] * 10, { cls: "hot", play: displaced ? script.play(way([[x(slot) - 4, 96, 0.05], [x(slot) - 4, 96, 0.4 + k * 0.03], [x(slot + 1) - 4, 96, 0.5 + k * 0.03]])) : undefined })}</g>;
      })}
      {disc(x(arrivalSlot), 30, 7, { cls: "hot", play: script.play(way([[x(arrivalSlot), 30, 0.1], [x(arrivalSlot), 74, 0.4]])) })}
      {box(x(arrivalSlot) - 4, 96, 8, 36, { cls: "hot", play: script.play(staysFrom(0.42), { rest: 0.9 }) })}
    </>
  );
};

/** Each slot owns a small neighbourhood, so a free slot far away is hopped backwards, one swap at a time, until it is close. */
export const hashHopscotch: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const slots = 11;
  const pitch = 18;
  const left = (240 - slots * pitch) / 2;
  const x = (i: number) => left + i * pitch + pitch / 2;
  const home = int(0, 2);
  const free = home + 6;
  const first = free - 2;
  const second = first - 2;
  const fillers = new Set([home + 1, home + 3, first, second, free - 1].map((v) => Math.min(v, slots - 1)));
  return (
    <>
      {script.sheet()}
      {range(slots).map((i) => box(x(i) - pitch / 2 + 1, 62, pitch - 2, 28, { key: i, cls: fillers.has(i) && i !== first && i !== second ? "fl lit" : "fl" }))}
      {box(x(home) - pitch / 2, 56, 4 * pitch, 40, { cls: "band" })}
      {disc(x(first), 76, 6, { cls: "fl lit", play: script.play(way([[x(first), 76, 0.05], [x(first), 76, 0.3], [x(free), 76, 0.42]])) })}
      {disc(x(second), 76, 6, { cls: "fl lit", play: script.play(way([[x(second), 76, 0.05], [x(second), 76, 0.5], [x(first), 76, 0.62]])) })}
      {disc(x(home + 1), 34, 6, { cls: "hot", play: script.play(way([[x(home + 1), 34, 0.1], [x(home + 1), 34, 0.66], [x(second), 76, 0.82]])) })}
    </>
  );
};

/** When the table gets crowded it doubles its buckets, and every key is rehashed into its new, shorter chain. */
export const hashResize: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const keys = 8;
  const before = range(keys).map(() => int(0, 3));
  const after = range(keys).map((i) => before[i] + (int(0, 1) ? 4 : 0));
  const stack = (buckets: number[], i: number) => buckets.slice(0, i).filter((b) => b === buckets[i]).length;
  const wide = (b: number) => 24 + b * 48;
  const narrow = (b: number) => 24 + b * 24;
  const move = 0.46;
  return (
    <>
      {script.sheet()}
      {range(4).map((b) => box(wide(b) + 2, 36, 44, 78, { key: b, cls: "fl", play: script.play(until(move)) }))}
      {range(8).map((b) => box(narrow(b) + 2, 36, 20, 78, { key: b, cls: "fl", play: script.play(staysFrom(move + 0.04), { rest: 0.9 }) }))}
      {range(keys).map((i) => disc(wide(before[i]) + 24, 104 - stack(before, i) * 14, 5, { key: i, cls: "hot", play: script.play(way([[wide(before[i]) + 24, 104 - stack(before, i) * 14, 0.06], [wide(before[i]) + 24, 104 - stack(before, i) * 14, move], [narrow(after[i]) + 12, 104 - stack(after, i) * 14, move + 0.14]])) }))}
    </>
  );
};

/** Several small counter rows, each indexed by its own hash: a count can only be over-estimated, so the minimum is the answer. */
export const hashCountMin: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const rows = [42, 75, 108];
  const cols = 8;
  const pitch = 20;
  const left = 56;
  const items = 4;
  const picks = range(items).map(() => rows.map(() => int(0, cols - 1)));
  const tally = range(rows.length).map(() => range(cols).map(() => 0));
  return (
    <>
      {script.sheet()}
      {rows.map((y, r) => range(cols).map((c) => box(left + c * pitch, y - 9, pitch - 3, 18, { key: `${r}-${c}` })))}
      {picks.map((choice, k) => {
        const t = beat(k, items + 1, 0.08, 0.84);
        return <g key={k}>
          {rows.map((y, r) => {
            const level = ++tally[r][choice[r]];
            return <g key={r}>{line(26, 75, left + choice[r] * pitch + 8, y, { cls: "ln faint", play: script.play(glow(t, t + 0.06), { rest: 0.1 }) })}{disc(left + choice[r] * pitch + 8, y + 3, 3, { cls: "hot", play: script.play(staysFrom(t + 0.02), { rest: 0.9 }) })}{level > 1 && disc(left + choice[r] * pitch + 8, y - 4, 2.4, { cls: "hot", play: script.play(staysFrom(t + 0.02), { rest: 0.9 }) })}</g>;
          })}
          {disc(26, 75, 6, { cls: "fl lit", play: script.play(blip(t - 0.01, 0.09), { rest: 0.1 }) })}
        </g>;
      })}
    </>
  );
};

/** Many items are counted by watching the rarest hash seen: a long run of leading zeros is a sign that many items passed. */
export const hashHyperLogLog: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const registers = 8;
  const pitch = 24;
  const left = (240 - registers * pitch) / 2;
  const x = (r: number) => left + r * pitch + pitch / 2;
  const events = 12;
  const heights = range(registers).map(() => 0);
  const raised: Array<{ r: number; level: number; at: number }> = [];
  const falls = range(events).map((e) => {
    const r = int(0, registers - 1);
    const rank = Math.min(5, 1 + Math.floor(-Math.log2(Math.max(0.03, float(0, 1)))));
    const at = beat(e, events, 0.06, 0.84);
    for (let level = heights[r] + 1; level <= rank; level++) raised.push({ r, level, at: at + 0.04 });
    heights[r] = Math.max(heights[r], rank);
    return { r, at };
  });
  return (
    <>
      {script.sheet()}
      {range(registers).map((r) => box(x(r) - 9, 40, 18, 78, { key: r, cls: "fl dashbox" }))}
      {raised.map(({ r, level, at }, i) => box(x(r) - 8, 118 - level * 14, 16, 12, { key: i, cls: "fl lit", play: script.play(staysFrom(at), { rest: 0.9 }) }))}
      {falls.map(({ r, at }, i) => disc(x(r), 28, 3.2, { key: i, cls: "hot", play: script.play(way([[x(r), 28, at], [x(r), 44, at + 0.04]], at + 0.04)) }))}
    </>
  );
};

/** Two sets are compared by the smallest-hashing element under several hash functions: the more often those agree, the more the sets overlap. */
export const hashMinHash: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const columns = 8;
  const xs = spread(columns, 28, 212);
  const inA = range(columns).map((i) => i < 6 && int(0, 3) > 0);
  const inB = range(columns).map((i) => i > 1 && int(0, 3) > 0);
  const both = range(columns).filter((i) => inA[i] && inB[i]);
  if (both.length === 0) inA[3] = inB[3] = true;
  const permutations = 4;
  const picks = range(permutations).map(() => {
    const rank = range(columns).map(() => float(0, 1));
    const order = range(columns).sort((p, q) => rank[p] - rank[q]);
    return { a: order.find((i) => inA[i]) ?? 0, b: order.find((i) => inB[i]) ?? 0 };
  });
  return (
    <>
      {script.sheet()}
      {xs.map((x, i) => <g key={i}>{box(x - 10, 28, 20, 18, { cls: inA[i] ? "fl lit" : "fl dashbox" })}{box(x - 10, 104, 20, 18, { cls: inB[i] ? "fl lit" : "fl dashbox" })}{inA[i] && inB[i] && line(x, 46, x, 104, { cls: "ln faint" })}</g>)}
      {picks.map(({ a, b }, p) => {
        const t = beat(p, permutations, 0.1, 0.84);
        const sx = spread(permutations, 70, 170)[p];
        return <g key={p}>{disc(xs[a], 37, 4, { cls: "hot", play: script.play(blip(t, 0.12), { rest: 0.1 }) })}{disc(xs[b], 113, 4, { cls: "hot", play: script.play(blip(t, 0.12), { rest: 0.1 }) })}{box(sx - 12, 66, 24, 18, { cls: a === b ? "fl lit" : "fl dashbox", play: script.play(staysFrom(t + 0.04), { rest: 0.9 }) })}</g>;
      })}
    </>
  );
};

/** A rolling hash slides along the text by dropping the character that leaves and adding the one that enters, never rereading the window. */
export const hashRolling: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const cells = 12;
  const width = 4;
  const pitch = 17;
  const left = (240 - cells * pitch) / 2;
  const x = (i: number) => left + i * pitch;
  const found = int(4, cells - width);
  const steps = found + 1;
  const time = (s: number) => beat(s, steps, 0.1, 0.8);
  const slide = (offset: number, y: number): Way[] => range(steps).map((s) => [x(s) + offset, y, time(s)]);
  return (
    <>
      {script.sheet()}
      {range(width).map((i) => box(x(0) + 40 + i * pitch, 30, pitch - 2, 18, { key: i, cls: "fl lit" }))}
      {range(cells).map((i) => box(x(i) + 1, 70, pitch - 2, 26, { key: i }))}
      {box(x(0), 64, width * pitch, 38, { cls: "band", play: script.play(way(slide(0, 64))) })}
      {disc(x(0) + 7, 112, 4, { cls: "fl", play: script.play(way(slide(7, 112))) })}
      {disc(x(width) + 7, 112, 4, { cls: "hot", play: script.play(way(slide(width * pitch + 7, 112))) })}
      {range(width).map((i) => box(x(found) + i * pitch + 1, 70, pitch - 2, 26, { key: i, cls: "fl lit", play: script.play(glow(time(found) + 0.02, 0.93), { rest: 0.9 }) }))}
    </>
  );
};

/** The same password stored with a fresh random salt gives a different digest every time, so equal passwords no longer look equal. */
export const hashSalting: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const ys = [38, 75, 112];
  const pattern = () => range(4).map(() => int(0, 1) === 1);
  const same = pattern();
  const split = 0.46;
  const digest = (y: number, bits: boolean[], play: ReturnType<Script["play"]>, tag: string) => bits.map((on, i) => box(170 + i * 12, y - 8, 10, 16, { key: `${tag}${y}${i}`, cls: on ? "fl lit" : "fl", play }));
  return (
    <>
      {script.sheet()}
      {box(104, 24, 36, 102, { cls: "fl dashbox" })}
      {ys.map((y) => <g key={y}>{box(28, y - 8, 22, 16, { cls: "fl lit" })}{line(50, y, 104, y, { cls: "ln faint" })}{line(140, y, 166, y, { cls: "ln faint" })}</g>)}
      {ys.map((y, i) => box(54, y - 8, 22, 16, { key: `s${i}`, cls: "fl", play: script.play(staysFrom(split + 0.06), { rest: 0.9 }) }))}
      {ys.map((y, i) => disc(65, y, 3, { key: `d${i}`, cls: "hot", play: script.play(staysFrom(split + 0.06), { rest: 0.9 }) }))}
      {ys.flatMap((y) => digest(y, same, script.play(until(split)), "a"))}
      {ys.flatMap((y) => digest(y, pattern(), script.play(staysFrom(split + 0.1), { rest: 0.9 }), "b"))}
    </>
  );
};

/** A stream is cut wherever its rolling hash hits a boundary, so a chunk that appears twice is stored once and just referenced. */
export const hashChunking: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const kinds = int(2, 3);
  const chunks = range(6).map(() => ({ kind: int(0, kinds - 1), width: int(22, 40) }));
  const total = chunks.reduce((sum, c) => sum + c.width + 4, 0);
  const scale = 196 / total;
  const stored: number[] = [];
  let cursor = 22;
  return (
    <>
      {script.sheet()}
      {chunks.map((chunk, i) => {
        const x = cursor;
        const w = chunk.width * scale;
        cursor += (chunk.width + 4) * scale;
        const isNew = !stored.includes(chunk.kind);
        if (isNew) stored.push(chunk.kind);
        const slot = stored.indexOf(chunk.kind);
        const t = beat(i, chunks.length, 0.08, 0.8);
        const cx = x + w / 2;
        const target = 32 + slot * 54;
        return <g key={i}>
          {box(x, 36, w, 24, { cls: chunk.kind % 2 ? "fl lit" : "fl", play: script.play(pop(t)) })}
          {disc(cx, 48, 2 + chunk.kind * 1.5, { cls: "hot", play: script.play(pop(t)) })}
          {isNew ? box(x, 36, w, 24, { cls: chunk.kind % 2 ? "fl lit" : "fl", play: script.play(way([[x, 36, t + 0.05], [target, 98, t + 0.14]])) }) : line(cx, 60, 32 + slot * 54 + 14, 98, { cls: "ln dash", play: script.play(glow(t + 0.04, t + 0.13), { rest: 0.1 }) })}
        </g>;
      })}
      {line(20, 34, 220, 34, { cls: "ln faint" })}
    </>
  );
};

/** A long message is cut into blocks, and one compression step folds each block into a running state that becomes the digest. */
export const hashMerkleDamgard: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const blocks = int(3, 4);
  const xs = spread(blocks, 68, 196);
  const time = (i: number) => beat(i, blocks, 0.12, 0.78);
  return (
    <>
      {script.sheet()}
      {line(30, 90, 214, 90, { cls: "ln faint" })}
      {xs.map((x, i) => <g key={i}>{box(x - 18, 70, 36, 40, { cls: "fl" })}{box(x - 18, 70, 36, 40, { cls: "fl lit", play: script.play(glow(time(i) + 0.02, 0.93), { rest: 0.9 }) })}{box(x - 13, 24, 26, 18, { cls: "fl lit", play: script.play(way([[x, 33, 0.04 + i * 0.01], [x, 33, time(i) - 0.04], [x, 80, time(i) + 0.03]], time(i) + 0.05)) })}</g>)}
      {disc(30, 90, 6, { cls: "fl lit" })}
      {disc(30, 90, 5, { cls: "hot", play: script.play(way([[30, 90, 0.06], ...xs.map((x, i): Way => [x, 90, time(i) + 0.03]), [214, 90, 0.88]])) })}
    </>
  );
};

/** Drop balls into bins at random and the first collision arrives far sooner than the number of bins suggests. */
export const hashBirthday: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const bins = 10;
  const xs = spread(bins, 24, 216);
  const used = new Set<number>();
  const balls: number[] = [];
  while (balls.length < 3 || !(balls.length > 1 && used.size < balls.length)) {
    const bin = int(0, bins - 1);
    balls.push(bin);
    used.add(bin);
    if (balls.length > 7) break;
  }
  const time = (i: number) => beat(i, balls.length, 0.08, 0.78);
  const seen = new Map<number, number>();
  return (
    <>
      {script.sheet()}
      {xs.map((x, i) => box(x - 9, 66, 18, 54, { key: i, cls: "fl dashbox" }))}
      {balls.map((bin, i) => {
        const level = seen.get(bin) ?? 0;
        seen.set(bin, level + 1);
        const y = 112 - level * 17;
        const last = i === balls.length - 1;
        return <g key={i}>{disc(xs[bin], 30, 6, { cls: last ? "hot" : "fl lit", play: script.play(way([[xs[bin], 30, time(i)], [xs[bin], y, time(i) + 0.07]])) })}{last && level > 0 && box(xs[bin] - 12, y - 10, 24, 20, { cls: "band", play: script.play(glow(time(i) + 0.07, 0.93), { rest: 0.9 }) })}</g>;
      })}
    </>
  );
};

/** Giving each ball two candidate bins and sending it to the emptier one keeps the loads remarkably even. */
export const hashTwoChoices: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const bins = 8;
  const xs = spread(bins, 24, 216);
  const load = range(bins).map(() => int(1, 3));
  const base = [...load];
  const balls = range(5).map(() => {
    const a = int(0, bins - 1);
    let b = int(0, bins - 1);
    if (b === a) b = (a + 3) % bins;
    const pick = load[a] <= load[b] ? a : b;
    const level = load[pick]++;
    return { a, b, pick, level };
  });
  return (
    <>
      {script.sheet()}
      {xs.map((x, i) => box(x - 10, 50, 20, 72, { key: i, cls: "fl dashbox" }))}
      {xs.flatMap((x, i) => range(base[i]).map((k) => disc(x, 114 - k * 15, 5.5, { key: `${i}-${k}`, cls: "fl lit" })))}
      {balls.map(({ a, b, pick, level }, i) => {
        const t = beat(i, balls.length, 0.08, 0.8);
        return <g key={i}>
          {[a, b].map((bin) => disc(xs[bin], 38, 3.5, { key: bin, cls: bin === pick ? "hot" : "fl", play: script.play(blip(t, 0.07), { rest: 0.1 }) }))}
          {disc(xs[pick], 28, 5.5, { cls: "hot", play: script.play(way([[xs[pick], 28, t + 0.04], [xs[pick], 114 - level * 15, t + 0.11]])) })}
        </g>;
      })}
    </>
  );
};
