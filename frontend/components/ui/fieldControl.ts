"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import type { Control } from "@/lib/actions/fields";

/** Given by a form row to the controls in it: a control joins with a way to read it, and gets back how to leave. */
export type JoinField = (read: () => Control | null) => () => void;

export const FieldContext = createContext<JoinField | null>(null);

/** Tells the form row around this control, if there is one, what the control holds. Null while it is disabled. */
export function useFieldControl(control: Control | null) {
  const join = useContext(FieldContext);
  const latest = useRef(control);
  useEffect(() => {
    latest.current = control;
  });
  useEffect(() => join?.(() => latest.current), [join]);
}
