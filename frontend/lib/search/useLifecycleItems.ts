"use client";

import { useEffect, useState } from "react";
import { adminList } from "../admin/client";
import type { AdminItem } from "../admin/types";

/** Every document with its status, for "publish …" in the palette; asked each time the owner starts typing a publishing verb, so a change just made is not offered again. */
export function useLifecycleItems(wanted: boolean): AdminItem[] {
  const [items, setItems] = useState<AdminItem[]>([]);

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    adminList().then((list) => current && setItems(list), () => undefined);
    return () => {
      current = false;
    };
  }, [wanted]);

  return items;
}
