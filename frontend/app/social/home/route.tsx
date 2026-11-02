import { SITE_URL } from "../../../lib/site";
import { fetchSiteProfile } from "../../../lib/siteProfile";
import { sectionCardModel } from "../../../lib/socialCard";
import { renderCard } from "../../../lib/socialImage";

/** The home page's share image: the site's name and tagline. */
export async function GET(request: Request) {
  const profile = await fetchSiteProfile();
  return renderCard(
    request,
    sectionCardModel({ eyebrow: profile.tagline, title: profile.brand, topicColor: null, siteUrl: SITE_URL }),
  );
}
