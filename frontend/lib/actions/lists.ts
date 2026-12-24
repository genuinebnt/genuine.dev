import { useEffect, useRef } from "react";

/**
 * The lists on the open admin page, with the filters above them and the rows that can be ticked (docs/AGENT-PLAN.md §71.3). A list
 * says what it has with {@link usePageList}, and the assistant's `ui.set_filter` and `ui.select_rows` use the same setters as the
 * page's own chips and ticks.
 */
export type PageFilter = {
  id: string;
  label: string;
  value: string;
  /** Its value when nothing is filtered. */
  cleared: string;
  /** What it can be; left out when any words will do. */
  choices?: readonly { value: string; label: string }[];
  /** How free words are written, such as a date. */
  example?: string;
  set: (value: string) => void;
};

export type PageList = {
  id: string;
  /** What the rows are, plural: "documents", "pictures". */
  label: string;
  filters: readonly PageFilter[];
  /** The rows on screen. */
  rows: readonly { id: string; title: string }[];
  /** How many match the filters, on screen or not. */
  total: number;
  /** The ids of the ticked rows and how to tick others in their place; left out when the rows have no ticks. */
  ticks?: { ticked: readonly string[]; set: (ids: string[]) => void };
};

/** The choices of a control that keeps them as names by value. */
export const choicesOf = (names: Readonly<Record<string, string>>) => Object.entries(names).map(([value, label]) => ({ value, label }));

const lists: (() => PageList)[] = [];

/** Registers a list; returns the function that takes it back when the list goes. */
export function registerList(read: () => PageList): () => void {
  lists.push(read);
  return () => {
    const at = lists.indexOf(read);
    if (at >= 0) lists.splice(at, 1);
  };
}

/** Says what a list has while its component is on screen; null while there is nothing to say, such as before it has loaded. */
export function usePageList(list: PageList | null) {
  const latest = useRef(list);
  useEffect(() => {
    latest.current = list;
  });
  const ready = list !== null;
  useEffect(() => (ready ? registerList(() => latest.current!) : undefined), [ready]);
}

export const openLists = (): PageList[] => lists.map((read) => read());

/** Enough to name what is on screen without filling the model's window. */
const ROWS_TOLD = 60;
const CHOICES_TOLD = 40;

/** A list as the assistant is told of it. */
export function listInWords({ id, label, filters, rows, total, ticks }: PageList): object {
  return {
    list: id,
    label,
    filters: filters.map((filter) => ({
      filter: filter.id,
      label: filter.label,
      value: filter.value,
      ...(filter.choices ? { choices: filter.choices.slice(0, CHOICES_TOLD).map((choice) => choice.value) } : {}),
      ...(filter.example ? { example: filter.example } : {}),
    })),
    rows: rows.slice(0, ROWS_TOLD).map((row) => (ticks ? { ...row, ticked: ticks.ticked.includes(row.id) } : { ...row })),
    on_screen: rows.length,
    matching: total,
    rows_can_be_ticked: ticks !== undefined,
  };
}
