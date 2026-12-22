import { useSyncExternalStore } from "react";

/** The widest screen that gets the phone layout; the stylesheet's `$phone-max` (`styles/_tokens.scss`) is the same number. */
export const PHONE_MAX_WIDTH = 760;

export const PHONE_QUERY = `(max-width: ${PHONE_MAX_WIDTH}px)`;

/** Whether `query` matches; false while rendering on the server, so the first paint matches the server's. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", listener);
      return () => list.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const usePhone = (): boolean => useMediaQuery(PHONE_QUERY);

/** A phone held sideways: too wide for the phone layout, too short for anything that floats (`$landscape-phone`). */
const LANDSCAPE_PHONE_QUERY = "(orientation: landscape) and (max-height: 500px) and (pointer: coarse)";

/** Whether a reading page has the reading bar and its sheets instead of the floating pill: a phone held either way. */
export const useReadingBar = (): boolean => useMediaQuery(`${PHONE_QUERY}, ${LANDSCAPE_PHONE_QUERY}`);

/** The widest screen of the tablet tier; the stylesheet's `$tablet-max` (`styles/_tokens.scss`) is the same number. */
export const TABLET_MAX_WIDTH = 1100;

export const TABLET_QUERY = `(min-width: ${PHONE_MAX_WIDTH + 1}px) and (max-width: ${TABLET_MAX_WIDTH}px)`;
