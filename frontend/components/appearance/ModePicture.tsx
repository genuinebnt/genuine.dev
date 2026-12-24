/**
 * A picture that exists once for light and once for dark (`<name>-light.webp`, `<name>-dark.webp`). The server cannot know which
 * mode a reader picked, so both are in the page and the stylesheet shows one; a lazy picture that is not shown is never fetched.
 */
export function ModePicture({ name, alt, width, height, className = "" }: { name: string; alt: string; width: number; height: number; className?: string }) {
  return (["light", "dark"] as const).map((mode) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={mode} className={`${className} when-${mode}`.trim()} src={`${name}-${mode}.webp`} width={width} height={height} alt={alt} loading="lazy" />
  ));
}
