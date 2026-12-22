import { ApiRequestError } from "./client";

/**
 * Why a screen could not read what it shows, as a sentence for the owner; `null` when the session ended, the one failure
 * that signing in again fixes.
 */
export function loadFailureReason(failure: unknown): string | null {
  if (!(failure instanceof ApiRequestError)) return "The server could not be reached.";
  if (failure.status === 401) return null;
  return failure.reason ?? `The server answered with an error (${failure.status}).`;
}
