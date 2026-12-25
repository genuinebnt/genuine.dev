/** What an error caught by the error boundary says about the API, so the page can tell "broke" from "unreachable". */
export type ApiFailure =
  | { kind: "unreachable" }
  | { kind: "status"; request: string; status: number }
  | { kind: "unknown" };

// `lib/api.ts` throws `GET /api/posts → 500`; a down backend surfaces as fetch's TypeError.
const STATUS_MESSAGE = /^(GET|POST|PUT|PATCH|DELETE) (\S+) → (\d{3})\b/;

/** Whether an error says only which request failed, which helps whoever fixes it and nobody who reads the page. */
export const namesARequest = (error: Error): boolean => STATUS_MESSAGE.test(error.message);

/** Marks an error of the server's own request. The browser gets none of its words, only this. */
export const UNREACHABLE = "api-unreachable";

export function describeFailure(error: Error & { digest?: string }): ApiFailure {
  if (error.digest === UNREACHABLE) return { kind: "unreachable" };
  const match = STATUS_MESSAGE.exec(error.message);
  if (match) return { kind: "status", request: `${match[1]} ${match[2]}`, status: Number(match[3]) };
  const cause = (error as { cause?: unknown }).cause;
  const refused = typeof cause === "object" && cause !== null && "code" in cause && ["ECONNREFUSED", "ENOTFOUND", "UND_ERR_CONNECT_TIMEOUT"].includes(String(cause.code));
  if (error instanceof TypeError && (error.message === "fetch failed" || refused)) return { kind: "unreachable" };
  return { kind: "unknown" };
}
