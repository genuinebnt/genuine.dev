import { ApiRequestError } from "../admin/client";

/** Turns a failed `adminAiSuggest` call into copy the author can act on. A 429
 *  means the provider itself rate-limited the request — the key is fine, it
 *  just needs a moment — which is different advice than every other failure
 *  (bad/missing key, network error, provider outage), so it gets its own
 *  message rather than folding into one generic "AI request failed." */
export function aiErrorMessage(err: unknown): string {
  if (err instanceof ApiRequestError && err.status === 429) {
    return "Rate limit hit on the AI provider — wait a moment and try again.";
  }
  return "AI request failed — check the API key in Settings → AI.";
}
