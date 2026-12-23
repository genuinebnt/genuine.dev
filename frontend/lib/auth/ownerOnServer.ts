import { cookies } from "next/headers";
import { API } from "../apiBase";

/** The sign-in cookie's names (backend `api/owner_cookie.rs`): the first over https, the second on a site served over http. */
const COOKIE_NAMES = ["__Host-owner", "owner"];

/**
 * An owner-only answer while a page is drawn on the server, so it arrives inside the page. Null for a visitor, who has no
 * sign-in to send and causes no request, and when the API refuses or cannot be reached: the page then asks from the browser.
 * Only for pages drawn per request; nothing read here may end up in a page that is kept and shown to someone else.
 */
export async function ownerAnswer<T>(path: string): Promise<T | null> {
  const jar = await cookies();
  const cookie = COOKIE_NAMES.map((name) => jar.get(name)).find(Boolean);
  if (!cookie) return null;
  try {
    const res = await fetch(`${API}${path}`, { cache: "no-store", headers: { cookie: `${cookie.name}=${cookie.value}` } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
