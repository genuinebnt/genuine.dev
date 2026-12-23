/**
 * A proposal is on screen before the owner has said yes to it, and a picture's address can carry text: a model fooled by what
 * it read could write the draft's words into one, and showing the proposal would send them. So nothing in a proposal is
 * fetched from another site until the owner takes it (docs/AGENT-THREATS.md T1).
 */

const FETCHED = ["src", "srcset", "poster", "data", "href", "xlink:href"] as const;
/** Elements that fetch what they point at by being shown. */
const FETCHES = "img, source, video, audio, track, iframe, embed, object, image, use, feImage";

const addresses = (element: Element): string[] =>
  FETCHED.flatMap((name) => {
    const value = element.getAttribute(name)?.trim();
    if (!value) return [];
    return name === "srcset" ? value.split(",").map((candidate) => candidate.trim().split(/\s+/)[0]) : [value];
  });

/** The other site `element` would ask, or null when it asks none beyond the addresses the owner's own text has (`own`). */
function otherSite(element: Element, own: string): string | null {
  for (const address of addresses(element)) {
    if (own.includes(address)) continue;
    let url: URL;
    try {
      url = new URL(address, window.location.href);
    } catch {
      continue;
    }
    if (url.protocol.startsWith("http") && url.origin !== window.location.origin) return url.host;
  }
  return null;
}

/** `html` with everything it would fetch from another site named instead of fetched. What `own`, the owner's text around it, fetches already stays. */
export function withheldMedia(html: string, own = ""): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  let changed = false;
  template.content.querySelectorAll(FETCHES).forEach((element) => {
    const host = otherSite(element, own);
    if (!host) return;
    changed = true;
    const said = document.createElement("span");
    said.className = "nv-withheld";
    said.textContent = `Loads from ${host} once you accept it`;
    element.replaceWith(said);
  });
  return changed ? template.innerHTML : html;
}
