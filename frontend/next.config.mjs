/** The build's own scripts and stylesheets, asked for by something that reads brotli: `scripts/precompress.mjs` has made a copy of each. */
const PRECOMPRESSED = [
  ["css", "text/css; charset=UTF-8"],
  ["js", "application/javascript; charset=UTF-8"],
].map(([extension, type]) => ({
  source: `/_next/static/:file(.*\\.${extension})`,
  has: [{ type: "header", key: "accept-encoding", value: "(.*\\bbr\\b.*)" }],
  type,
}));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // Part of every build file's name. Change it when copies kept along the way (Cloudflare, a browser) have to be left behind for good:
  // those of 20 December were packed without their length, which `scripts/precompress.mjs` has given every file since.
  outputHashSalt: "2026-12-24",
  // The share-image route reads its fonts from disk; standalone output only carries
  // files it can trace, so name them.
  outputFileTracingIncludes: { "/social/[slug]": ["./assets/og/*.ttf"] },
  // `forbidden()` renders `app/forbidden.tsx` with a real 403, for drafts that are not public.
  experimental: {
    authInterrupts: true,
    // How old a page fetched ahead of the press may be (`components/motion/PageLinks.tsx`), in seconds.
    staleTimes: { static: 60 },
  },
  // Types are checked once, by the native TypeScript 7 compiler (`npm run typecheck`,
  // a CI step of its own), which is far faster than Next's in-build check on the
  // TS 6 API. Checking twice would only cost build time.
  typescript: { ignoreBuildErrors: true },
  // Uploaded images are stored as site-relative `/uploads/*` paths (portable
  // across environments). Proxy them to the backend so they resolve in dev;
  // in prod Caddy fronts `/uploads` directly.
  //
  // The Content-Security-Policy's `report-uri` is a same-origin relative path the *browser*
  // posts to directly (not something `lib/api.ts`'s absolute-URL fetches cover),
  // so it needs its own rewrite too — in prod Caddy already fronts `/api`.
  // Renamed admin routes keep working from bookmarks.
  async redirects() {
    return [
      { source: "/admin/settings/navbar", destination: "/admin/settings/navigation", permanent: true },
      { source: "/admin/settings/theme", destination: "/admin/settings/appearance", permanent: true },
      { source: "/admin/settings/layout", destination: "/admin/settings/appearance", permanent: true },
      { source: "/admin/settings/analytics", destination: "/admin/analytics", permanent: true },
      { source: "/blog", destination: "/writing", permanent: true },
      { source: "/blog/:slug", destination: "/writing/:slug", permanent: true },
      // Tags became filters on topic pages; `/topics` picks the topic a tag belongs to.
      { source: "/tags", destination: "/topics", permanent: true },
      { source: "/tags/:tag", destination: "/topics?tag=:tag", permanent: true },
      // Both became parts of the Follow page. The addresses under `/newsletter/` are links in emails, and stay.
      { source: "/newsletter", destination: "/follow", permanent: true },
      { source: "/feeds", destination: "/follow?by=feed#feeds", permanent: true },
    ];
  },
  async rewrites() {
    const api = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3001";
    const pages = [
      { source: "/uploads/:path*", destination: `${api}/uploads/:path*` },
      // Comments carry the reader's GitHub sign-in in a cookie, so the browser calls them on its own origin.
      { source: "/api/discussions/:path*", destination: `${api}/api/discussions/:path*` },
      // A post's own Markdown (M348): `/writing/<slug>.md`. The API answers it, so drafts are 404 and the file is marked noindex.
      { source: "/writing/:slug([^/]+)\\.md", destination: `${api}/api/posts/:slug/markdown` },
      // Books are plain download links on this origin, for a post and for a series.
      { source: "/api/:shelf(posts|series)/:slug/epub", destination: `${api}/api/:shelf/:slug/epub` },
      { source: "/api/csp-report", destination: `${api}/api/csp-report` },
      // Per-topic and per-series feeds are backend routes beside frontend pages
      // (`/topics/[topic]`, `/series/[slug]`); in prod Caddy sends them to the backend,
      // this does the same in dev.
      { source: "/topics/:file([^/]+\\.(?:xml|atom|json))", destination: `${api}/topics/:file` },
      { source: "/series/:file([^/]+\\.(?:xml|atom|json))", destination: `${api}/series/:file` },
      { source: "/til.xml", destination: `${api}/til.xml` },
      { source: "/til.atom", destination: `${api}/til.atom` },
      { source: "/til.json", destination: `${api}/til.json` },
      { source: "/feed.atom", destination: `${api}/feed.atom` },
      { source: "/changelog.xml", destination: `${api}/changelog.xml` },
    ];
    return {
      // Only a build has the copies; the dev server makes its files as it goes.
      beforeFiles: process.env.NODE_ENV === "production"
        ? PRECOMPRESSED.map(({ source, has }) => ({ source, has, destination: "/_next/static/:file.br" }))
        : [],
      afterFiles: pages,
    };
  },
  // The Content-Security-Policy is not here: it carries a new nonce for every page, so `proxy.ts` sets it.
  async headers() {
    return [
      ...(process.env.NODE_ENV === "production" ? PRECOMPRESSED : []).map(({ source, has, type }) => ({
        source,
        has,
        headers: [{ key: "Content-Encoding", value: "br" }, { key: "Content-Type", value: type }, { key: "Vary", value: "Accept-Encoding" }],
      })),
      // A review link is a bearer secret: no cache may keep the page.
      { source: "/r/:token", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          // The microphone is for speaking to the assistant. It is allowed on every page because a browser keeps the policy of
          // the page the owner first opened while they move about the site; frames from elsewhere still cannot use it, and the
          // browser still asks the owner.
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
      // The editor's preview frames this one route; the rest of the site stays unframeable.
      {
        source: "/draft-preview",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
      // The festival settings frame a page to show a theme on it (`lib/themeFrame.ts`).
      { source: "/:path*", has: [{ type: "query", key: "theme-frame" }], headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      // A toy's page is framed by the post it is in; its own policy says that too.
      { source: "/sealed", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
};
export default nextConfig;
