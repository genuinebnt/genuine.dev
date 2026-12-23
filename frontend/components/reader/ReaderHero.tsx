import type { CSSProperties } from "react";
import { PostCover } from "../cover/PostCover";

/**
 * The article's own picture across the top of a phone, behind the reading bar (Refresh board 55): the uploaded cover, or the drawing its
 * card has. The stylesheet draws it on phones only and moves it a little slower than the text.
 */
export function ReaderHero({ image, alt, metadata, color }: { image: string | null; alt: string; metadata?: Record<string, unknown>; color: string }) {
  if (!image && !metadata?.cover) return null;
  return (
    <div className="rdr-hero" style={{ "--c": color } as CSSProperties}>
      <div className="cv" aria-hidden={image ? undefined : true}>
        {image ? (
          // An upload is an arbitrary file with unknown dimensions, not a build-time asset.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={alt} />
        ) : (
          <PostCover metadata={metadata} />
        )}
      </div>
    </div>
  );
}
