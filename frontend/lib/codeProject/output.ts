/** Sent by a code project's block when its output is put under it or taken away, so the popup can offer it as one of its parts. */
export const OUTPUT_EVENT = "cp:output";
export interface OutputChange {
  readonly shown: boolean;
}
