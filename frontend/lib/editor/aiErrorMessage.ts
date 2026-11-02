import { ApiRequestError } from "../admin/client";

/** Turns a failed editor AI call into copy the author can act on. The server's own sentence
 *  (a switched-off feature, a spent monthly cap, the provider's error, a missing key) is the
 *  real cause, so it is shown whenever there is one; the fallbacks only cover answers that
 *  carry no message, such as a gateway timeout or a dropped connection. */
export function aiErrorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (err.status === 429) return "Rate limit hit on the AI provider — wait a moment and try again.";
    if (err.reason) return err.reason;
    if (err.status === 401) return "You're signed out — sign in again and retry.";
    if (err.status === 504 || err.status === 502) return "The AI took too long to answer — try a shorter selection or retry.";
    return `The server answered ${err.status} with no explanation — check the API logs.`;
  }
  if (err instanceof TypeError) return "Couldn't reach the server — check your connection and retry.";
  if (err instanceof Error && err.message) return err.message;
  return "The AI didn't answer — retry in a moment.";
}
