/**
 * The page every toy runs in (ADR 2026-12-23-toys-in-a-sealed-frame). It holds nothing of its own: the page around it hands over the toy once,
 * and what the toy may do is decided here, by the policy this page is served with, whatever the toy says.
 */
export const SEALED_PATH = "/sealed";

/** The frame's own rights, the same as the policy's `sandbox`: scripts run, in an origin that is nobody's. */
export const SEALED_RIGHTS = "allow-scripts";

/**
 * `sandbox` without `allow-same-origin` gives the page an origin of its own, so it has no cookies, no storage and no way to the page around it,
 * also when somebody opens the address by itself. Nothing may be loaded from anywhere but the text it was handed.
 */
export const SEALED_POLICY = [
  `sandbox ${SEALED_RIGHTS}`,
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join("; ");

/** What the page says once it can take the toy. */
export const WAITING = "waiting";

/** Written into its own document, the toy keeps the policy of the page: a document that is opened again stays the same document. */
export const SEALED_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>A toy from a post</title><script>
addEventListener("message", (event) => {
  if (event.source !== parent || typeof event.data?.toy !== "string") return;
  document.open();
  document.write(event.data.toy);
  document.close();
});
parent.postMessage({ toy: "${WAITING}" }, "*");
</script></html>`;
