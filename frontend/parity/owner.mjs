/** Signing in as the owner, for the checks that open admin pages. */

/** The sign-in: `token` for direct API calls (`Authorization: Bearer`), the rest for `enterAs`. `null` when refused. */
export async function signIn(api, passphrase) {
  if (!passphrase) return null;
  const response = await fetch(`${api}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passphrase }) });
  if (!response.ok) return null;
  // The server puts the token in the cookie only, so that no page script can read it.
  const [name, token] = response.headers.getSetCookie()[0].split(";")[0].split(/=(.*)/s);
  return { name, token, endsAt: (await response.json()).ends_at };
}

/** Makes every page of `context` at `base` open signed in. */
export async function enterAs(context, owner, base) {
  await context.addCookies([{ name: owner.name, value: owner.token, url: base, httpOnly: true, sameSite: "Strict" }]);
  await context.addInitScript((ends) => {
    try { localStorage.setItem("owner-session-ends", String(ends)); } catch { /* a page without storage */ }
  }, owner.endsAt * 1000);
}
