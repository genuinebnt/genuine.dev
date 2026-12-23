import { ApiRequestError } from "../admin/client";
import { failureWords } from "../failureWords";

/** Turns a failed editor AI call into copy the author can act on. The server's own sentence
 *  (a switched-off feature, a spent monthly cap, the provider's error, a missing key) is the
 *  real cause, so it is shown whenever there is one; the fallbacks only cover answers that
 *  carry no message, such as a gateway timeout or a dropped connection. */
export function aiErrorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (err.reason) return err.reason;
    if (err.status === 429) return "The AI provider takes no more requests on this key for now. Wait a moment and try again.";
    if (err.status === 401) return "You're signed out — sign in again and retry.";
    if (err.status === 504 || err.status === 502) return "The AI took too long to answer — try a shorter selection or retry.";
    return `The server answered ${err.status} with no explanation — check the API logs.`;
  }
  return failureWords(err, "The AI didn't answer — retry in a moment.");
}
