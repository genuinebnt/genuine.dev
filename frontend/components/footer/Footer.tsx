import Link from "next/link";
import type { CSSProperties } from "react";
import { API } from "../../lib/api";
import { publishingCadence, splitTagline, type FooterSummary } from "../../lib/footer";
import type { SiteProfile } from "../../lib/siteProfile";
import { deriveTopic, topicColor } from "../../lib/topic";
import { NewsletterForm } from "./NewsletterForm";
import { OverlayLink, SystemStatus } from "./FooterLive";
import { postPath } from "../../lib/cmsPages";

/** The apex site and its sibling projects, all on the owner's domain. */
const FAMILY = [
  { label: "genuinebasil.dev", href: "https://genuinebasil.dev" },
  { label: "anneal · Rust prep", href: "https://anneal.genuinebasil.dev" },
  { label: "cairn", href: "https://genuinebasil.dev/projects/cairn" },
  { label: "All projects", href: "https://genuinebasil.dev/#systems" },
];

async function loadSummary(): Promise<FooterSummary | null> {
  try {
    const res = await fetch(`${API}/api/footer`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as FooterSummary) : null;
  } catch {
    // The footer must never take a page down with it.
    return null;
  }
}

function seriesNote(metadata?: Record<string, unknown>): string | null {
  const series = metadata?.series as { part?: unknown } | undefined;
  const part = Number(series?.part);
  return Number.isFinite(part) && part > 0 ? `part ${part}` : null;
}

/** Site footer (docs/redesign Footer board), rendered on the server; three small client islands. */
export default async function Footer({
  profile,
  topicColors,
}: {
  profile: SiteProfile;
  topicColors: Record<string, string>;
}) {
  const summary = await loadSummary();
  const { lead, last } = splitTagline(profile.tagline || profile.brand);
  const cadence = summary ? publishingCadence(summary.posts_last_90_days) : null;
  const latest = summary?.latest ?? null;
  const topic = latest ? deriveTopic(latest.metadata) : "";
  const build = process.env.BUILD_SHA?.slice(0, 7) ?? "dev";
  const year = new Date().getFullYear();

  return (
    <footer className="ft2">
      <div className="ft2-top">
        <div className="ft2-brand">
          <Link className="hd-logo" href="/" aria-label={`${profile.brand} home`}>
            <span className="hd-mk" aria-hidden="true">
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
        {latest && (
          <div className="ft2-latest">
            <div className="ft2-lab">Latest</div>
            <Link className="rail-row" href={postPath(latest.slug)} style={{ "--c": topicColor(topic, topicColors) } as CSSProperties}>
              <span className="rail-top">
                <span className="rail-t">{latest.title}</span>
                <span className="rail-m">{latest.reading_min} min</span>
              </span>
              <span className="rail-bar">
                <u />
              </span>
              {latest.summary && <span className="rail-why">{latest.summary}</span>}
              <span className="rail-tags">
                {topic && <span className="rail-tp">{topic}</span>}
                <span className="rail-k">
                  {[latest.date ? new Date(latest.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null, seriesNote(latest.metadata)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </Link>
          </div>
        )}
      </div>

      <div className="ft2-cols">
        <div>
          <h6>Read</h6>
          <ul>
            <li><Link href="/writing">All writing</Link></li>
            <li><Link href="/series">Series</Link></li>
            <li><Link href="/tags">Topics</Link></li>
            <li><Link href="/wiki">Wiki</Link></li>
          </ul>
        </div>
        <div>
          <h6>Explore</h6>
          <ul>
            <li><Link href="/graph">Graph</Link></li>
            <li><Link href="/discover">Discover</Link></li>
            <li><OverlayLink event="open-cmdk" label="Search" shortcut="⌘K" /></li>
            <li><OverlayLink event="open-kbd-help" label="Shortcuts" shortcut="?" /></li>
          </ul>
        </div>
        <div>
          <h6>The family</h6>
          <ul>
            {FAMILY.map((link) => (
              <li key={link.href}><a href={link.href}>{link.label}</a></li>
            ))}
          </ul>
        </div>
        <div>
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
          <SystemStatus />
          <span>Rust · axum · Next.js · Postgres</span>
          <span>build {build}</span>
          <span className="sp" />
          <span>© {year} {profile.brand}</span>
          <a className="ft2-up" href="#" aria-label="Back to top">↑ Top</a>
        </div>
      </div>
    </footer>
  );
}
