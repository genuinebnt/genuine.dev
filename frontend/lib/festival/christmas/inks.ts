import type { Look } from "../look";

/** Candle and lamp light. */
export const warmInk = (look: Look) => (look.light ? [176, 112, 16] : [250, 208, 122]);
