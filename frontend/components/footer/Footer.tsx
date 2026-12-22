import Link from "next/link";
import { API } from "../../lib/api";
import { buildTape, loadFooterSummary, publishingCadence, splitTagline } from "../../lib/footer";
import type { SiteFeatures } from "../../lib/siteFeatures";
import type { SiteProfile } from "../../lib/siteProfile";
import type { Topic } from "../../lib/topic";
import { word } from "../../lib/words";
import { Timeline } from "./Timeline";
import { NewsletterForm } from "./NewsletterForm";
import { OverlayLink, SystemStatus } from "./FooterLive";

/** The apex site and its sibling projects, all on the owner's domain. */
const FAMILY = [
  { label: "genuinebasil.dev", href: "https://genuinebasil.dev" },
  { label: "anneal · Rust prep", href: "https://anneal.genuinebasil.dev" },
  { label: "cairn", href: "https://genuinebasil.dev/projects/cairn" },
  { label: "All projects", href: "https://genuinebasil.dev/#systems" },
];

/** Site footer (docs/redesign Footer board), rendered on the server; three small client islands. */
export default async function Footer({
  profile,
  topics,
  features,
}: {
  profile: SiteProfile;
  topics: Topic[];
  features: SiteFeatures;
}) {
  const summary = await loadFooterSummary();
  const { lead, last } = splitTagline(profile.tagline || profile.brand);
  const cadence = summary ? publishingCadence(summary.posts_last_90_days) : null;
  const tape = buildTape(summary?.year ?? [], topics, new Date());
  const build = process.env.BUILD_SHA?.slice(0, 7) ?? "dev";
  const year = new Date().getFullYear();

  return (
    <footer className="ft2">
      <div className="ft2-top">
        <div className="ft2-brand">
          <Link className="k-logo" href="/" aria-label={`${profile.brand} home`}>
            <span className="k-mk" aria-hidden="true">
              <span style={{ background: "var(--acc)" }} />
              <span style={{ background: "var(--vio)" }} />
              <span style={{ background: "var(--grn)" }} />
              <span style={{ boxShadow: "inset 0 0 0 1px var(--line)" }} />
            </span>
          </Link>
          <h3>
            {lead}
            <em className="rgb">{last}</em>
          </h3>
        </div>
        <div className="ft2-join">
          <NewsletterForm />
          <div className="ft2-feeds">
            {summary && summary.subscribers > 0 && (
              <span>
                {summary.subscribers} {summary.subscribers === 1 ? "reader" : "readers"}
                {cadence ? ` · ${cadence}` : ""}
              </span>
            )}
            <a href={`${API}/feed.xml`}>RSS</a>
            <a href={`${API}/feed.json`}>JSON</a>
          </div>
        </div>
      </div>

      {tape.marks.length > 0 && <Timeline {...tape} />}

      <div className="ft2-cols">
        <div className="ft2-read">
          <h6>Read</h6>
          <ul>
            <li><Link href="/writing">All articles</Link></li>
            <li><Link href="/series">Series</Link></li>
            <li><Link href="/topics">Topics</Link></li>
            <li><Link href="/wiki">Wiki</Link></li>
          </ul>
        </div>
        <div className="ft2-explore">
          <h6>Explore</h6>
          <ul>
            <li><Link href="/graph">Graph</Link></li>
            <li><Link href="/discover">Discover</Link></li>
            <li><OverlayLink event="open-cmdk" label="Search" shortcut="⌘K" /></li>
            <li><OverlayLink event="open-kbd-help" label="Shortcuts" shortcut="?" /></li>
          </ul>
        </div>
        {/* No menu lists these, so a phone keeps them too. */}
        <div className="ft2-more">
          <h6>Also here</h6>
          <ul>
            {features.til && <li><Link href="/til">{word("til")}</Link></li>}
            <li><Link href="/changelog">Changelog</Link></li>
            {features.guestbook && <li><Link href="/guestbook">{word("guestbook")}</Link></li>}
          </ul>
        </div>
        <div className="ft2-family">
          <h6>The family</h6>
          <ul>
            {FAMILY.map((link) => (
              <li key={link.href}><a href={link.href}>{link.label}</a></li>
            ))}
          </ul>
        </div>
        <div className="ft2-elsewhere">
          <h6>Elsewhere</h6>
          <ul>
            {profile.github_enabled && profile.github_url && (
              <li><a href={profile.github_url}>GitHub</a></li>
            )}
            {profile.linkedin_enabled && profile.linkedin_url && (
              <li><a href={profile.linkedin_url}>LinkedIn</a></li>
            )}
            {profile.twitter_enabled && profile.twitter_url && (
              <li><a href={profile.twitter_url}>Twitter / X</a></li>
            )}
            <li><Link href="/admin/login">Sign in</Link></li>
          </ul>
        </div>
      </div>

      <div className="ft2-bot">
        <div>
          <div className="ft2-stat">
            <SystemStatus />
            <span className="ft2-stack">Rust · axum · Next.js · Postgres</span>
            <span className="sp" />
            <span>build {build}</span>
          </div>
          <div className="ft2-copy">
            <span>© {year} {profile.brand}</span>
            <span className="sp" />
            <Link className="ft2-signin" href="/admin/login">Sign in</Link>
            <a className="ft2-up" href="#" aria-label="Back to top">↑ Top</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
