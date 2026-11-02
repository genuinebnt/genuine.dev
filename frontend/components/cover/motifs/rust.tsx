import { CX, CY, W, cycle, range, vars, type MotifDraw } from "./draw";

export const rustTape: MotifDraw = ({ int, secs }) => {
  const cells = int(5, 8);
  const width = 200 / cells;
  const written = new Set(range(int(1, 3)).map(() => int(0, cells - 1)));
  return (
    <>
      {range(cells).map((i) => <rect key={i} className={written.has(i) ? "fl lit" : "fl"} x={20 + i * width + 2} y={58} width={width - 4} height={34} rx={6} />)}
      <rect className="hot a-head" x={22} y={50} width={width - 4} height={6} rx={3} style={{ ...secs(3.5, 6), ...vars({ "--dx": `${(cells - 1) * width}px` }), animationTimingFunction: `steps(${cells - 1})` }} />
    </>
  );
};

export const rustBorrow: MotifDraw = ({ int, secs }) => {
  const slots = int(3, 4);
  const gap = 200 / slots;
  const style = secs(3, 5);
  return (
    <>
      {range(slots).map((i) => <rect key={i} className="fl" x={20 + i * gap + 8} y={58} width={gap - 16} height={34} rx={8} />)}
      <path className="ln dash a-blink" d={`M${20 + gap / 2} 52 Q${20 + gap} 24 ${20 + gap * 1.5} 52`} style={style} />
      <circle className="hot a-move" cx={20 + gap / 2} cy={75} r={8} style={{ ...style, ...vars({ "--dx": `${gap * (slots - 1)}px` }) }} />
    </>
  );
};

export const rustLifetimes: MotifDraw = ({ int, secs }) => {
  const bars = int(3, 5);
  const t = secs(4, 6);
  const rowHeight = 96 / bars;
  return range(bars).map((i) => {
    const x = 20 + i * 14;
    const y = 24 + i * rowHeight;
    return (
      <g key={i}>
        <rect className={i === bars - 1 ? "fl lit a-grow" : "fl a-grow"} x={x} y={y} width={200 - i * 28} height={rowHeight - 8} rx={6} style={{ ...t, animationDelay: `${i * 0.35}s` }} />
        <text className="tx" x={x + 8} y={y + (rowHeight - 8) / 2 + 3.5}>{`'${String.fromCharCode(97 + i)}`}</text>
      </g>
    );
  });
};

export const rustCas: MotifDraw = ({ int, secs }) => {
  const nodes = int(4, 6);
  const gap = 200 / nodes;
  return (
    <>
      {range(nodes).map((i) => (
        <g key={i}>
          <rect className={i === nodes - 1 ? "fl dashbox" : "fl"} x={20 + i * gap + 4} y={64} width={gap - 22} height={30} rx={6} />
          {i < nodes - 1 && <line className="ln" x1={20 + i * gap + gap - 18} y1={79} x2={20 + (i + 1) * gap + 4} y2={79} />}
        </g>
      ))}
      <path className="hot a-head" d={`M${20 + gap / 2 - 4} 46 l8 0 l-4 8 z`} style={{ ...secs(4, 6), ...vars({ "--dx": `${gap * (nodes - 2)}px` }), animationTimingFunction: `steps(${nodes - 2})` }} />
      <rect className="band a-flag" x={20 + gap * int(1, nodes - 2) + 4} y={98} width={gap - 22} height={6} rx={3} style={secs(2, 3)} />
    </>
  );
};

export const rustTrait: MotifDraw = ({ int, float }) => {
  const impls = int(4, 6);
  const turn = float(0, 6);
  return (
    <>
      {range(impls).map((i) => {
        const angle = (i / impls) * Math.PI * 2 - Math.PI / 2 + turn * 0.02;
        const x = CX + Math.cos(angle) * 70;
        const y = CY + Math.sin(angle) * 46;
        return (
          <g key={i}>
            <line className="ln faint" x1={CX} y1={CY} x2={x} y2={y} />
            <rect className="fl a-flag" x={x - 14} y={y - 9} width={28} height={18} rx={5} style={cycle(impls * 0.7, (i * 0.7))} />
          </g>
        );
      })}
      <circle className="fl lit" cx={CX} cy={CY} r={13} />
    </>
  );
};

export const rustMacro: MotifDraw = ({ int }) => {
  const rows = int(3, 4);
  return range(rows).map((row) => {
    const count = 2 ** row;
    const gap = 200 / count;
    return range(count).map((i) => (
      <rect key={`${row}-${i}`} className={row === rows - 1 ? "fl lit a-appear" : "fl a-appear"} x={20 + i * gap + gap / 2 - 7} y={24 + row * (96 / rows)} width={14} height={14} rx={3} style={cycle(5, row * 0.5)} />
    ));
  });
};

export const rustFuture: MotifDraw = ({ int, secs }) => {
  const states = int(3, 4);
  const gap = 200 / states;
  return (
    <>
      {range(states).map((i) => (
        <g key={i}>
          <rect className="fl" x={20 + i * gap + 4} y={52} width={gap - 20} height={30} rx={15} />
          {i < states - 1 && <line className="ln faint" x1={20 + i * gap + gap - 16} y1={67} x2={20 + (i + 1) * gap + 4} y2={67} />}
        </g>
      ))}
      <rect className="hot a-head" x={20 + 8} y={58} width={gap - 28} height={18} rx={9} style={{ ...secs(3, 5), ...vars({ "--dx": `${gap * (states - 1)}px` }), animationTimingFunction: `steps(${states - 1})` }} />
      {range(3).map((i) => <circle key={i} className="hot a-pulse" cx={CX - 14 + i * 14} cy={110} r={3} style={cycle(1.6, i * 0.25)} />)}
    </>
  );
};

export const rustUnsafe: MotifDraw = ({ int, secs }) => {
  const border = int(110, 140);
  return (
    <>
      <rect className="ln dash" x={14} y={26} width={border - 14} height={98} rx={10} />
      {range(int(3, 5)).map((i) => <rect key={i} className="fl" x={26 + (i % 2) * 38} y={38 + Math.floor(i / 2) * 30} width={30} height={20} rx={5} />)}
      {range(int(2, 4)).map((i) => <rect key={`o${i}`} className="fl lit" x={border + 24 + (i % 2) * 36} y={38 + Math.floor(i / 2) * 34} width={28} height={20} rx={5} />)}
      <circle className="hot a-move" cx={34} cy={75} r={6} style={{ ...secs(3, 5), ...vars({ "--dx": `${border + 40}px` }) }} />
    </>
  );
};
