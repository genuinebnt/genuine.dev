"use client";

import { useLightMode, useNextMode, useReaderMode } from "../../lib/useLightMode";
import { tonightsMoon } from "../../lib/moon";
import { cycleMode, type ThemeMode } from "../../lib/theme";
import IconButton from "../ui/IconButton";

/** What is on; for system also what that gives, which its icon cannot say. */
const NAMES: Record<ThemeMode, (light: boolean) => string> = {
  light: () => "Light mode",
  dark: () => "Dark mode",
  system: (light) => `System, ${light ? "light" : "dark"} now`,
};

/**
 * The one place a wide screen chooses light, dark or system; a press goes to the next. Phones choose in "You" and in a post's text
 * sheet. The three icons are all drawn and the stylesheet picks, as the server does not know the reader's mode.
 */
export function ModeButton() {
  const mode = useReaderMode();
  const next = useNextMode();
  const light = useLightMode();
  return (
    <IconButton label={`${NAMES[mode](light)}: switch to ${next}`} hint="theme" className="hd-mode" saysState onClick={(event) => cycleMode(event.currentTarget)}>
      <svg className="in-light" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
      </svg>
      <svg className="in-dark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" opacity="0.35" />
        {/* The server draws it too, and its night can be the next one already. */}
        <path d={tonightsMoon()} suppressHydrationWarning />
      </svg>
      <svg className="in-system" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="1.75" y="2.75" width="12.5" height="8.5" rx="1.5" />
        <path d="M8 11.25v2.5M5.25 13.75h5.5" />
      </svg>
    </IconButton>
  );
}
