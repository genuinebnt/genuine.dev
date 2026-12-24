import type { CSSProperties } from "react";
import { CARD_COLORS as C, CARD_HEIGHT, CARD_WIDTH, SCENE_HEIGHT, SCENE_WIDTH, SMALL_TYPE, smallTypeSize, splitLastWord, titleSize, type SocialCardModel } from "../../lib/socialCard";

/**
 * The share image (docs/redesign AuthorTools `.og`), drawn once for both places it
 * appears: rendered to PNG by `app/social/[slug]` (Satori, so flex layout and inline
 * styles only) and shown scaled in the Author tools preview.
 *
 * `scene` is the address or the data of a theme's picture. It stands along the foot of
 * the card, and the words move up to leave it free.
 */
export function SocialCardArt({ model, scene = null }: { model: SocialCardModel; scene?: string | null }) {
  const frame: CSSProperties = {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    display: "flex",
    flexDirection: "column",
    position: "relative",
    justifyContent: scene ? "flex-start" : "space-between",
    gap: scene ? 30 : 0,
    padding: scene ? "56px 72px" : "64px 72px",
    color: C.fg,
    fontFamily: "Inter",
    backgroundColor: C.bg,
    backgroundImage: [
      `radial-gradient(circle at 100% 0%, ${model.color}40, transparent 55%)`,
      `linear-gradient(${C.grid} 2px, transparent 2px)`,
      `linear-gradient(90deg, ${C.grid} 2px, transparent 2px)`,
    ].join(", "),
    backgroundSize: `100% 100%, 64px 64px, 64px 64px`,
    border: `2px solid ${C.line}`,
  };

  const small = scene ? smallTypeSize(model) : SMALL_TYPE;
  const domain = <span style={{ display: "flex", flexShrink: 0, fontFamily: "JetBrains Mono", fontSize: small, color: C.dim }}>{model.domain}</span>;
  const isTitle = !(model.layout === "quote" && model.quote) && !(model.layout === "diagram" && model.image);

  return (
    <div style={frame}>
      {scene && <Scene src={scene} height={isTitle ? SCENE_HEIGHT : SCENE_HEIGHT * BESIDE_MORE} />}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 36 }}>
        <Eyebrow model={model} size={small} />
        {scene && domain}
      </div>
      {isTitle ? (
        <Title text={model.title} size={titleSize(model.title)} />
      ) : model.layout === "quote" ? (
        <QuoteBody model={model} tight={scene !== null} />
      ) : (
        <DiagramBody model={model} tight={scene !== null} />
      )}
      {!scene && domain}
    </div>
  );
}

/** How much of a scene's size is left under a quote or a cover, which are taller than a title. */
const BESIDE_MORE = 0.76;

function Scene({ src, height }: { src: string; height: number }) {
  const width = Math.round((height * SCENE_WIDTH) / SCENE_HEIGHT);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={width} height={height} style={{ position: "absolute", right: 0, bottom: 0 }} />;
}

function Eyebrow({ model, size }: { model: SocialCardModel; size: number }) {
  return (
    <span style={{ display: "flex", flexShrink: 1, alignItems: "center", gap: 14, fontFamily: "JetBrains Mono", fontSize: size, color: model.color }}>
      <span style={{ width: 14, height: 14, flexShrink: 0, borderRadius: 7, backgroundColor: model.color }} />
      <span style={{ flexShrink: 1 }}>{model.eyebrow}</span>
    </span>
  );
}

/** The board's title: heavy, tight, with its last word in the site's accent gradient. */
function Title({ text, size }: { text: string; size: number }) {
  const [head, last] = splitLastWord(text);
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        fontSize: size,
        fontWeight: 800,
        lineHeight: 1.06,
        letterSpacing: "-0.03em",
        maxWidth: 1000,
      }}
    >
      {/* One item per word, so the line breaks between words as text would. */}
      {head
        .split(" ")
        .filter(Boolean)
        .map((word, i) => (
          <span key={i} style={{ marginRight: "0.25em" }}>
            {word}
          </span>
        ))}
      <span
        style={{
          backgroundImage: `linear-gradient(90deg, ${C.accent}, ${C.violet}, ${C.blue})`,
          backgroundClip: "text",
          color: "transparent",
          // The colour ends with the line, which is tighter than a letter that hangs below it.
          paddingBottom: "0.14em",
          marginBottom: "-0.14em",
        }}
      >
        {last}
      </span>
    </div>
  );
}

function QuoteBody({ model, tight }: { model: SocialCardModel; tight: boolean }) {
  const isLong = (model.quote ?? "").length > 140;
  const size = tight ? (isLong ? 34 : 46) : isLong ? 40 : 52;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: tight ? 16 : 28, maxWidth: 1000 }}>
      <span style={{ display: "flex", fontSize: size, fontWeight: 800, lineHeight: 1.18, letterSpacing: "-0.02em" }}>
        “{model.quote}”
      </span>
      <span style={{ display: "flex", fontSize: 28, color: C.muted }}>{model.title}</span>
    </div>
  );
}

function DiagramBody({ model, tight }: { model: SocialCardModel; tight: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: tight ? "flex-start" : "center", justifyContent: "space-between", gap: 48 }}>
      <div style={{ display: "flex", width: 520 }}>
        <Title text={model.title} size={Math.min(titleSize(model.title), 56)} />
      </div>
      {/* Satori draws <img>; next/image has no place in a generated PNG. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={model.image ?? ""}
        alt=""
        width={tight ? 400 : 480}
        height={tight ? 250 : 300}
        style={{ objectFit: "cover", objectPosition: model.imagePosition, borderRadius: 18, border: `2px solid ${C.line}` }}
      />
    </div>
  );
}
