import { describe, expect, it } from "vitest";
import { addColumn, addRow, cleanCell, readNumbers, removeColumn, removeRow, setCell, writeNumbers } from "./chartNumbers";

const CHART = ':::chart "p99" ms lower\nqueue | 8 threads | 32 threads\nMutex | 104 | 410\nLock-free | 38 | 71\n:::';
const change = (source: string, by: (numbers: string[][]) => string[][]) => writeNumbers(source, by(readNumbers(source)));

describe("a chart's numbers", () => {
  it("are read as a table and written back as they were", () => {
    expect(readNumbers(CHART)).toEqual([["queue", "8 threads", "32 threads"], ["Mutex", "104", "410"], ["Lock-free", "38", "71"]]);
    expect(change(CHART, (numbers) => numbers)).toBe(CHART);
  });

  it("change one at a time", () => {
    expect(change(CHART, (numbers) => setCell(numbers, 2, 2, "68"))).toBe(CHART.replace("71", "68"));
  });

  it("stay a table with bars where they were written as one", () => {
    const piped = ':::chart "p99"\n| queue | ms |\n|---|---|\n| Mutex | 104 |\n:::';
    expect(change(piped, (numbers) => setCell(numbers, 1, 1, "9"))).toBe(':::chart "p99"\n| queue | ms |\n| Mutex | 9 |\n:::');
  });

  it("keep an empty name at either end from being read as the line's edge", () => {
    const unnamed = change(CHART, (numbers) => setCell(setCell(numbers, 0, 0, ""), 0, 2, ""));
    expect(readNumbers(unnamed)[0]).toEqual(["", "8 threads", ""]);
    expect(readNumbers(unnamed)[1]).toEqual(["Mutex", "104", "410"]);
  });

  it("grow and shrink by rows and columns that can be drawn at once", () => {
    expect(readNumbers(change(CHART, addRow))[3]).toEqual(["Row 3", "0", "0"]);
    expect(readNumbers(change(CHART, addColumn)).map((cells) => cells[3])).toEqual(["Column 3", "0", "0"]);
    expect(change(change(CHART, addRow), (numbers) => removeRow(numbers, 3))).toBe(CHART);
    expect(change(change(CHART, addColumn), (numbers) => removeColumn(numbers, 3))).toBe(CHART);
  });

  it("start from the smallest table where a chart has none, and lose nothing from uneven rows", () => {
    expect(readNumbers(':::chart "New"\n:::')).toEqual([["", "Value"], ["Row 1", "0"]]);
    expect(readNumbers(':::chart "Odd"\na | b\nx | 1 | 2\n:::')).toEqual([["a", "b", ""], ["x", "1", "2"]]);
  });

  it("take numbers as people write them and nothing else", () => {
    for (const written of ["1,200", "0.5", "1e5", " 71 "]) expect(cleanCell(1, 1, written)).toBe(written.trim());
    for (const wrong of ["", "-4", "fast", "1.2.3", "∞"]) expect(cleanCell(1, 1, wrong)).toBeNull();
    expect(cleanCell(0, 1, "8 | 16")).toBe("8 / 16");
  });
});
