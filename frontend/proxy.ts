import { NextResponse, type NextRequest } from "next/server";
import { findRedirect, findTagRedirect } from "./lib/redirects";
import { RETIRED_PATH_HEADER, findRetired } from "./lib/retired";

/**
 * The gateway for addresses that no longer show their own page. A page component can't set
 * a response status, so this is the one place that can: a renamed or moved page answers 301
 * to where it lives now, an old tag link (`?tag=`) answers 301 to the tag it was merged into,
 * and a retired page is rewritten to `/gone` with a 410 that says
 * what happened and where to go instead.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const moved = await findRedirect(pathname);
  if (moved) return NextResponse.redirect(new URL(`${moved}${search}`, request.url), 301);

  const retag = await findTagRedirect(searchParams);
  if (retag) return NextResponse.redirect(new URL(`${pathname}?${retag}`, request.url), 301);

  if (!(await findRetired(pathname))) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set(RETIRED_PATH_HEADER, pathname);
  return NextResponse.rewrite(new URL("/gone", request.url), { status: 410, request: { headers } });
}

export const config = {
  // Pages only: assets, the API and files with an extension never name a moved or retired page.
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
