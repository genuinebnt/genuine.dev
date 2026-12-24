import type { Look } from "../look";

/** Candle and lamp light. */
export const warmInk = (look: Look) => (look.light ? [176, 112, 16] : [250, 208, 122]);

/** A lamp behind a window by day, when it does not shine. */
export const DAY_LAMP = "#f0b64c";
/** The same lamp once the evening has come. */
export const LAMP_AT_DUSK = "#ffcf66";
