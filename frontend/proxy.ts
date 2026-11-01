import { NextResponse, type NextRequest } from "next/server";
import { RETIRED_PATH_HEADER, findRetired } from "./lib/retired";

/**
 * Answers 410 for retired pages. A page component can't set a response status, so
 * this is the one place that can: it rewrites the request to `/gone`, which says
 * what happened and where to go instead.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!(await findRetired(pathname))) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set(RETIRED_PATH_HEADER, pathname);
  return NextResponse.rewrite(new URL("/gone", request.url), { status: 410, request: { headers } });
}

export const config = {
  // Pages only: assets, the API and files with an extension never name a retired page.
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
