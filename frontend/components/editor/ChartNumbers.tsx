"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useEdgeFade } from "../../hooks/useEdgeFade";
import { addColumn, addRow, cleanCell, MAX_ROWS, MAX_SERIES, readNumbers, removeColumn, removeRow, setCell, writeNumbers, type Numbers } from "../../lib/editor/chartNumbers";
import { DraftField } from "./DraftField";
import ErrorNote from "../ui/ErrorNote";

/** A column is as wide as its longest cell, within these many characters. */
const NARROWEST = 4;
const WIDEST = 22;

const widthOf = (numbers: Numbers, column: number) => Math.min(WIDEST, Math.max(NARROWEST, ...numbers.map((cells) => cells[column].length)));

/** The numbers behind a chart, as a table to type in. The chart follows each number as it is typed. */
export function ChartNumbers({ source, onChange }: { source: string; onChange: (source: string) => void }) {
  const numbers = readNumbers(source);
  const [header, ...rows] = numbers;
  const table = useRef<HTMLDivElement>(null);
  /** The cell last typed in, whose row and column the Remove buttons name. */
  const [at, setAt] = useState<{ row: number; column: number } | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const goTo = useRef<string | null>(null);
  useEdgeFade(table, "x");

  const focusCell = (row: number, column: number) => {
    const cell = table.current?.querySelector<HTMLInputElement>(`[data-cell="${row}:${column}"]`);
    cell?.focus();
    cell?.select();
    return cell !== null && cell !== undefined;
  };
  // A new row or column is there to be named, once it has been drawn.
  useEffect(() => {
    if (goTo.current === null) return;
    const [row, column] = goTo.current.split(":").map(Number);
    if (focusCell(row, column)) goTo.current = null;
  });
  // A column that grows while its cell is typed in stays in sight.
  const widths = header.map((_, c) => widthOf(numbers, c)).join();
  useEffect(() => {
    const cell = document.activeElement;
    if (cell && table.current?.contains(cell)) cell.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [widths]);

  const write = (next: Numbers) => onChange(writeNumbers(source, next));
  const row = Math.min(at?.row || rows.length, rows.length);
  const column = Math.min(at?.column || header.length - 1, header.length - 1);
  const named = (name: string, otherwise: string) => name || otherwise;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, fromRow: number, fromColumn: number) => {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" || event.key === "Enter" ? 1 : 0;
    if (step === 0 || event.nativeEvent.isComposing) return;
    event.preventDefault();
    focusCell(fromRow + step, fromColumn);
  };
  const cell = (value: string, r: number, c: number) => (
    <DraftField
      kind={r > 0 && c > 0 ? "decimal" : "text"}
      enterKeyHint="next"
      data-cell={`${r}:${c}`}
      aria-label={r === 0 ? (c === 0 ? "What the rows are" : `Name of column ${c}`) : c === 0 ? `Name of row ${r}` : `${named(rows[r - 1][0], `Row ${r}`)}, ${named(header[c], `column ${c}`)}`}
      value={value}
      clean={(typed) => cleanCell(r, c, typed)}
      onWrite={(next) => write(setCell(numbers, r, c, next))}
      onFocus={() => setAt({ row: r, column: c })}
      onInput={(event) => setWrong(cleanCell(r, c, event.currentTarget.value) === null ? event.currentTarget.value : null)}
      onKeyDown={(event) => onKeyDown(event, r, c)}
    />
  );
  return (
    <div className="k-fld ed-num" role="group" aria-label="Numbers" onBlur={() => setWrong(null)}>
      <span className="k-fld-l">Numbers</span>
      <div ref={table} className="ed-num-t" data-fade="x">
        <table>
          <thead>
            <tr>
              {header.map((name, c) => (
                <th key={c} scope="col" style={{ "--ch": widthOf(numbers, c) } as CSSProperties}>
                  {cell(name, 0, c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((cells, index) => (
              <tr key={index}>
                {cells.map((value, c) =>
                  c === 0 ? (
                    <th key={c} scope="row">
                      {cell(value, index + 1, c)}
                    </th>
                  ) : (
                    <td key={c}>{cell(value, index + 1, c)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {wrong !== null && (
        <ErrorNote>
          {wrong.trim() ? `“${wrong.trim()}” is not a number of zero or more.` : "A number goes here."} The chart keeps the last one.
        </ErrorNote>
      )}
      <div className="ed-num-a">
        <button
          type="button"
          className="k-btn xs"
          disabled={rows.length >= MAX_ROWS}
          onClick={() => {
            goTo.current = `${numbers.length}:0`;
            write(addRow(numbers));
          }}
        >
          + Row
        </button>
        <button
          type="button"
          className="k-btn xs"
          disabled={header.length > MAX_SERIES}
          onClick={() => {
            goTo.current = `0:${header.length}`;
            write(addColumn(numbers));
          }}
        >
          + Column
        </button>
      </div>
      <div className="ed-num-a rm">
        <button type="button" className="k-btn xs ghost" disabled={rows.length === 1} aria-label={`Remove the row ${named(rows[row - 1][0], String(row))}`} onClick={() => write(removeRow(numbers, row))}>
          <span className="k-btn-label">Remove {named(rows[row - 1][0], `row ${row}`)}</span>
        </button>
        <button type="button" className="k-btn xs ghost" disabled={header.length === 2} aria-label={`Remove the column ${named(header[column], String(column))}`} onClick={() => write(removeColumn(numbers, column))}>
          <span className="k-btn-label">Remove {named(header[column], `column ${column}`)}</span>
        </button>
      </div>
    </div>
  );
}
