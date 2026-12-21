import type { CSSProperties } from "react";
import { CARD_COLORS as C, CARD_HEIGHT, CARD_WIDTH, splitLastWord, titleSize, type SocialCardModel } from "../../lib/socialCard";

/**
 * The share image (docs/redesign AuthorTools `.og`), drawn once for both places it
 * appears: rendered to PNG by `app/social/[slug]` (Satori, so flex layout and inline
 * styles only) and shown scaled in the Author tools preview.
 */
export function SocialCardArt({ model }: { model: SocialCardModel }) {
  const frame: CSSProperties = {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    padding: "64px 72px",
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

  return (
    <div style={frame}>
      <Eyebrow model={model} />
      {model.layout === "quote" && model.quote ? (
        <QuoteBody model={model} />
      ) : model.layout === "diagram" && model.image ? (
        <DiagramBody model={model} />
      ) : (
        <Title text={model.title} size={titleSize(model.title)} />
      )}
      <span style={{ display: "flex", fontFamily: "JetBrains Mono", fontSize: 26, color: C.dim }}>{model.domain}</span>
    </div>
  );
}

function Eyebrow({ model }: { model: SocialCardModel }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: "JetBrains Mono", fontSize: 26, color: model.color }}>
      <span style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: model.color }} />
      {model.eyebrow}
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
        }}
      >
        {last}
      </span>
    </div>
  );
}

function QuoteBody({ model }: { model: SocialCardModel }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 28, maxWidth: 1000 }}>
      <span style={{ display: "flex", fontSize: model.quote && model.quote.length > 140 ? 40 : 52, fontWeight: 800, lineHeight: 1.18, letterSpacing: "-0.02em" }}>
        “{model.quote}”
      </span>
      <span style={{ display: "flex", fontSize: 28, color: C.muted }}>{model.title}</span>
    </div>
  );
}

function DiagramBody({ model }: { model: SocialCardModel }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 48 }}>
      <div style={{ display: "flex", width: 520 }}>
        <Title text={model.title} size={Math.min(titleSize(model.title), 56)} />
      </div>
      {/* Satori draws <img>; next/image has no place in a generated PNG. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={model.image ?? ""}
        alt=""
        width={480}
        height={300}
        style={{ objectFit: "cover", objectPosition: model.imagePosition, borderRadius: 18, border: `2px solid ${C.line}` }}
      />
    </div>
  );
}
