import { SEALED_PAGE, SEALED_POLICY } from "../../lib/toy/sealed";

/** Kept out of `proxy.ts`: this page has a policy of its own, and a second one beside it would refuse the toy's scripts. */
export function GET() {
  return new Response(SEALED_PAGE, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": SEALED_POLICY,
      // Nothing on the way may add a script of its own to the page.
      "Cache-Control": "public, max-age=3600, no-transform",
    },
  });
}
