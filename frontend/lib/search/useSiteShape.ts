"use client";

import { useEffect, useState } from "react";
import { getNavSummary, getNavigation } from "../api";
import { defaultNavigation, parseNavigation, type NavSummary, type NavigationSettings } from "../navigation";

/**
 * What the palette needs to know about the site's shape: the owner's areas and widgets (which pages are on, what they are
 * called) and the series order (for next and previous part). Asked once, the first time the palette opens.
 */
export function useSiteShape(open: boolean): { navigation: NavigationSettings; summary: NavSummary | null } {
  const [navigation, setNavigation] = useState<NavigationSettings>(defaultNavigation);
  const [summary, setSummary] = useState<NavSummary | null>(null);
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    if (!open || asked) return;
    setAsked(true);
    getNavigation().then((value) => setNavigation(parseNavigation(value)), () => undefined);
    getNavSummary().then(setSummary, () => undefined);
  }, [open, asked]);

  return { navigation, summary };
}
