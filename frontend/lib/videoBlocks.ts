/** Where a video plays: YouTube's own player, on the address that sets no cookies before it starts. */
export const VIDEO_PLAYER = "https://www.youtube-nocookie.com";

/**
 * Plays the video of a `:::link-card` where it stands. Until its play button is pressed the page has asked YouTube for nothing, and the button
 * is a plain link to the video: a press meant for a new tab, or a page whose scripts have not loaded, follows it.
 */
export function attachVideos(root: HTMLElement): () => void {
  const onClick = (event: MouseEvent) => {
    const button = (event.target as Element | null)?.closest<HTMLAnchorElement>(".video[data-video] > .vid-play");
    if (!button || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const figure = button.parentElement as HTMLElement;
    const { video = "", start } = figure.dataset;
    const player = document.createElement("iframe");
    player.className = "vid-player";
    player.src = `${VIDEO_PLAYER}/embed/${encodeURIComponent(video)}?autoplay=1${start ? `&start=${start}` : ""}`;
    player.title = figure.querySelector("figcaption b")?.textContent?.trim() || "Video";
    player.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    player.allowFullscreen = true;
    // The player refuses to start for a page that does not say where it is.
    player.referrerPolicy = "strict-origin-when-cross-origin";
    button.replaceWith(player);
    player.focus();
  };
  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}
