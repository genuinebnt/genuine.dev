"use client";

import { useEffect, useState } from "react";
import { defaultPageLayout, readPageLayout, type PageLayoutSettings } from "./pageLayout";

/** Owner-set per-page widths, kept in sync across tabs and the settings page. */
export function usePageLayout(): PageLayoutSettings {
  const [settings, setSettings] = useState<PageLayoutSettings>(defaultPageLayout);

  useEffect(() => {
    setSettings(readPageLayout());
    const sync = () => setSettings(readPageLayout());
    window.addEventListener("page-layout-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("page-layout-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return settings;
}
