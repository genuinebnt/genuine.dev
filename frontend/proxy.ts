import { NextResponse, type NextRequest } from "next/server";
import { OWNER_COOKIES } from "./lib/auth/ownerCookies";
import { NONCE_HEADER, POLICY_HEADER, contentPolicy, makeNonce } from "./lib/contentPolicy";
import { FOR_BROWSERS, FOR_CLOUDFLARE, mayBeKept } from "./lib/edgeCopies";
import { findRedirect, findTagRedirect } from "./lib/redirects";
import { RETIRED_PATH_HEADER, findRetired } from "./lib/retired";
import { ARRIVED_HEADER } from "./lib/speed/arrived";
import { isFrameAddress } from "./lib/themeFrame";

/**
 * The gateway for addresses that no longer show their own page. A page component can't set
 * a response status, so this is the one place that can: a renamed or moved page answers 301
 * to where it lives now, an old tag link (`?tag=`) answers 301 to the tag it was merged into,
 * and a retired page is rewritten to `/gone` with a 410 that says
 * what happened and where to go instead.
 *
 * Every page also gets its Content-Security-Policy here, with a nonce of its own: Next reads it from the request's
 * policy header and puts it on the scripts it writes, the root layout on the site's own. A page Cloudflare may keep is kept with
 * its nonce (ADR 2026-12-23-public-pages-kept-near-readers).
 */
export async function proxy(request: NextRequest) {
  const arrived = Date.now();
  const { pathname, search, searchParams } = request.nextUrl;
  const moved = await findRedirect(pathname);
  if (moved) return NextResponse.redirect(new URL(`${moved}${search}`, request.url), 301);

  const retag = await findTagRedirect(searchParams);
  if (retag) return NextResponse.redirect(new URL(`${pathname}?${retag}`, request.url), 301);

  const nonce = makeNonce();
  const policy = contentPolicy(pathname, nonce, { framed: isFrameAddress(searchParams) });
  const headers = new Headers(request.headers);
  headers.set(NONCE_HEADER, nonce);
  headers.set(POLICY_HEADER, policy);
  headers.set(ARRIVED_HEADER, String(arrived));

  let response: NextResponse;
  if (await findRetired(pathname)) {
    headers.set(RETIRED_PATH_HEADER, pathname);
    response = NextResponse.rewrite(new URL("/gone", request.url), { status: 410, request: { headers } });
  } else {
    response = NextResponse.next({ request: { headers } });
    const signedIn = OWNER_COOKIES.some((name) => request.cookies.has(name));
    if (mayBeKept({ method: request.method, pathname, search, signedIn })) {
      response.headers.set(FOR_CLOUDFLARE.name, FOR_CLOUDFLARE.value);
      response.headers.set("Cache-Control", FOR_BROWSERS);
    }
  }
  response.headers.set(POLICY_HEADER, policy);
  return response;
}

export const config = {
  // Everything that can answer with a page, which includes a missing file: only the API, what is served as it lies on disk and the page
  // a toy runs in (`app/sealed`, with a policy of its own) are left out.
  matcher: ["/((?!api/|_next/|uploads/|sealed$|icons/|fonts/|sw\\.js$|favicon\\.ico$).*)"],
};
