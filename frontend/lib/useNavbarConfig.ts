"use client";

import { useEffect, useState } from "react";
import { defaultNavbarSettings, readNavbarSettings, type NavbarSettings } from "./navbar";

export function useNavbarConfig(): NavbarSettings {
  const [settings, setSettings] = useState<NavbarSettings>(defaultNavbarSettings);

  useEffect(() => {
    setSettings(readNavbarSettings());
    const sync = () => setSettings(readNavbarSettings());
    window.addEventListener("navbar-config-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("navbar-config-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return settings;
}
