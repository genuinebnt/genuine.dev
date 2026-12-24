import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SocialCardArt } from "../components/social/SocialCardArt";
import type { Outfit } from "./festivals";
import { keepsPictures, shareTheme } from "./shareTheme";
import { fetchFestivals } from "./siteTheme";
import { CARD_HEIGHT, CARD_WIDTH, type SocialCardModel } from "./socialCard";

/** Read once per server: the fonts never change while it runs. */
const fonts = Promise.all(
  [
    ["Inter", "Inter-Regular.ttf", 400],
    ["Inter", "InterDisplay-ExtraBold.ttf", 800],
    ["JetBrains Mono", "JetBrainsMono-Medium.ttf", 500],
  ].map(async ([name, file, weight]) => ({
    name: name as string,
    data: await readFile(join(process.cwd(), "assets", "og", file as string)),
    weight: weight as 400 | 500 | 800,
    style: "normal" as const,
  })),
);

/** `scripts/share-pictures.mjs` has drawn them. */
async function pictureOf(theme: Outfit) {
  const picture = await readFile(join(process.cwd(), "public", "festivals", `${theme}-share.png`));
  return `data:image/png;base64,${picture.toString("base64")}`;
}

/**
 * Draws a card as a 1200×630 PNG, in the theme that is on where that may be shown
 * (`shareTheme`). A request carrying `v` (the version the page links with) may be cached
 * for good; one without it, for an hour. What goes into a message may hold a festival,
 * so nobody on the way may keep it.
 */
export async function renderCard(request: Request, model: SocialCardModel, options: { download?: string } = {}) {
  const versioned = new URL(request.url).searchParams.has("v");
  const asker = request.headers.get("user-agent");
  const theme = shareTheme(await fetchFestivals(), new Date(), asker);
  const response = new ImageResponse(<SocialCardArt model={model} scene={theme && (await pictureOf(theme))} />, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts: await fonts,
    headers: {
      "cache-control": !keepsPictures(asker) ? "no-store" : versioned ? "public, max-age=31536000, immutable" : "public, max-age=3600",
      vary: "User-Agent",
      ...(options.download ? { "content-disposition": `attachment; filename="${options.download}"` } : {}),
    },
  });
  return response;
}
