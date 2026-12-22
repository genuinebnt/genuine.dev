import { API } from "../api";

/**
 * The owner's sign-in is a cookie page scripts cannot read (backend `api/owner_cookie.rs`), so a page keeps only when it ends.
 * That is a hint for what to draw, never proof: the server decides on every request.
 */
const ENDS_KEY = "owner-session-ends";

// Where the token itself was kept before it moved into the cookie. A copy left behind would still sign someone in.
try {
  if (typeof window !== "undefined") localStorage.removeItem("folio_token");
} catch {
  // A browser that blocks storage kept no copy.
}

/** Sent when the server refused the sign-in on an admin request, so whichever screen is open can ask for the passphrase. */
export const AUTH_REFUSED_EVENT = "auth-refused";

/** When this browser's sign-in ends, in epoch milliseconds; `null` when it has none. */
export function sessionEnds(): number | null {
  const stored = typeof window === "undefined" ? null : localStorage.getItem(ENDS_KEY);
  const ends = Number(stored);
  return stored && Number.isFinite(ends) ? ends : null;
}

/** Whether this browser signed in and has not been told otherwise; true past the end too, where the sign-in sheet takes over. */
export const hasSession = (): boolean => sessionEnds() !== null;

/** Keeps the end of the sign-in the server just put in the cookie. False when the answer was not a sign-in. */
export function rememberSession(answer: { ends_at?: number }): boolean {
  if (typeof answer.ends_at !== "number") return false;
  localStorage.setItem(ENDS_KEY, String(answer.ends_at * 1000));
  window.dispatchEvent(new Event("auth-change"));
  return true;
}

/** `fetch` against the API as the owner: the browser adds the sign-in cookie, also in development where the API has its own port. */
export const ownerFetch = (path: string, init: RequestInit = {}): Promise<Response> => fetch(`${API}${path}`, { ...init, credentials: "include" });

/** What a sign-in attempt came to; the form shows each case differently. */
export type LoginResult =
  | { kind: "signed-in" }
  | { kind: "wrong"; attemptsLeft: number }
  | { kind: "locked"; retryAfterSecs: number }
  | { kind: "unreachable" };

/** Signs in with the owner's passphrase. The server counts wrong attempts and locks the form. */
export async function login(passphrase: string): Promise<LoginResult> {
  let res: Response;
  try {
    res = await ownerFetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passphrase }),
    });
  } catch {
    return { kind: "unreachable" };
  }
  const body = (await res.json().catch(() => ({}))) as {
    ends_at?: number;
    attempts_left?: number;
    retry_after_secs?: number;
  };
  if (res.ok && rememberSession(body)) return { kind: "signed-in" };
  if (res.status === 429) return { kind: "locked", retryAfterSecs: body.retry_after_secs ?? 900 };
  if (res.status === 401) return { kind: "wrong", attemptsLeft: body.attempts_left ?? 0 };
  return { kind: "unreachable" };
}

/** What asking for more time came to. */
export type RenewResult = "renewed" | "refused" | "unreachable";

/**
 * Swaps the sign-in for a new one while it is still valid ("Stay signed in"). `refused` means the server no longer
 * accepts it (it ended, or the owner signed out everywhere): only the passphrase gets a session back.
 */
export async function renewSession(): Promise<RenewResult> {
  let res: Response;
  try {
    res = await ownerFetch("/api/auth/renew", { method: "POST" });
  } catch {
    return "unreachable";
  }
  const body = (await res.json().catch(() => ({}))) as { ends_at?: number };
  if (res.ok && rememberSession(body)) return "renewed";
  return res.status === 401 ? "refused" : "unreachable";
}
