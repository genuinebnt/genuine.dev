const MARK = "data-unread";

/**
 * Marks each picture on the page that could not be loaded, and takes the mark away once it could. One listener for all of them, because
 * most stand in rendered articles where no component draws them. Returns what stops it.
 */
export function markUnreadPictures(page: Document): () => void {
  const unread = (picture: HTMLImageElement) => picture.setAttribute(MARK, "");
  const onError = ({ target }: Event) => {
    if (target instanceof HTMLImageElement) unread(target);
  };
  const onLoad = ({ target }: Event) => {
    if (target instanceof HTMLImageElement) target.removeAttribute(MARK);
  };
  // Neither event bubbles, so both are caught on the way down.
  page.addEventListener("error", onError, true);
  page.addEventListener("load", onLoad, true);
  // Those that failed before this ran. An SVG without a size of its own also has no width, so the browser is asked to draw it.
  for (const picture of page.images) {
    if (picture.currentSrc && picture.complete && picture.naturalWidth === 0) picture.decode().catch(() => unread(picture));
  }
  return () => {
    page.removeEventListener("error", onError, true);
    page.removeEventListener("load", onLoad, true);
  };
}
