/** The query parameter a hand-off link carries: the conversation to open, so the same job shows on the other device (M288). */
export const HANDOFF_PARAM = "agent";

/** The link that opens a conversation's panel on another device, on the same site. */
export function handoffLink(origin: string, thread: string): string {
  return `${origin}/admin?${HANDOFF_PARAM}=${encodeURIComponent(thread)}`;
}

/** The conversation a hand-off link asks for, or null when the address carries none. */
export function threadFromSearch(search: string): string | null {
  const value = new URLSearchParams(search).get(HANDOFF_PARAM)?.trim();
  return value && /^[0-9a-f-]{8,64}$/i.test(value) ? value : null;
}

/** The address without the hand-off parameter, so a reload does not open the panel again. */
export function withoutHandoff(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(HANDOFF_PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}
