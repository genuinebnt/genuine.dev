"use client";

import { useEffect, useState } from "react";
import { adminWorkflows, type WorkflowItem } from "../admin/workflows";

/** The owner's routines, asked each time they start a "run …" phrase so a routine just made or switched is not stale. */
export function useWorkflowItems(wanted: boolean): WorkflowItem[] {
  const [items, setItems] = useState<WorkflowItem[]>([]);

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    adminWorkflows().then((list) => current && setItems(list.workflows), () => undefined);
    return () => {
      current = false;
    };
  }, [wanted]);

  return items;
}
