"use client";

import { useEffect, useState } from "react";
import { DEFAULT_ANALYTICS_RULES, type AnalyticsRules } from "./analyticsRules";
import { fetchAnalyticsRules } from "./siteTheme";

/** The saved analytics rules; the defaults until they arrive, so a figure is never titled for a rule that is not the owner's. */
export function useAnalyticsRules(): AnalyticsRules {
  const [rules, setRules] = useState(DEFAULT_ANALYTICS_RULES);
  useEffect(() => {
    let cancelled = false;
    void fetchAnalyticsRules().then((value) => {
      if (!cancelled) setRules(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return rules;
}
