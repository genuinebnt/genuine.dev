/** How far from the end still counts as "at the end", so a fractional scroll position or a half-drawn line does not stop following. */
const END_SLACK_PX = 24;

/** Whether a scroll box is showing its newest line. */
export function atEnd(box: { scrollTop: number; clientHeight: number; scrollHeight: number }): boolean {
  return box.scrollHeight - box.scrollTop - box.clientHeight <= END_SLACK_PX;
}
