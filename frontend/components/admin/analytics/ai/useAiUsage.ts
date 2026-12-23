"use client";

import { useCallback } from "react";
import { fetchUsage, readView, viewHref, type StartedBy } from "../../../../lib/admin/aiUsage";
import type { Range } from "../../../../lib/admin/figures";
import { useAddressView, useFigures } from "../figuresHooks";

export const useUsageView = () => useAddressView(readView, viewHref);

export function useUsageReport(range: Range, who: StartedBy | null) {
  const ask = useCallback((signal: AbortSignal) => fetchUsage(range, who, signal), [range, who]);
  return useFigures(ask);
}
