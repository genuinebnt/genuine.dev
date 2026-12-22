import type { SeriesRecord } from "../../../lib/series";
import type { StatusKind } from "../../../lib/statusLabel";

export const SERIES_STATUS: Record<SeriesRecord["status"], StatusKind> = {
  in_progress: "progress",
  complete: "complete",
};
