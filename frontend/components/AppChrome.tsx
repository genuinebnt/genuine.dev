"use client";

import { usePathname } from "next/navigation";
import Footer from "./Footer";
import { usePageLayout } from "../lib/usePageLayout";
import { widthForPath } from "../lib/pageLayout";

/**
 * Chooses page chrome by route.
 *
 * Panel pages (`panel-fullbleed`) fill the viewport height below the nav. Their
 * *width* is the owner's call, per surface, from Admin → Settings → Layout —
 * reading pages default to a centred measure, canvases to full bleed. See
 * `lib/pageLayout.ts` for the defaults and the reasoning.
 *
 * The admin editor is the one surface with no width setting: its file tree,
 * document and inspector are a single three-column instrument.
 *
 * Auth pages centre their card with a full-height flex container, also no footer.
 *
 * Home, portfolio case studies, series detail, and 404 use padded shell + footer.
 * `/series` (the index) is a panel page, same as `/projects` — both use the same
 * `.projects-shell` layout, which the footer doesn't fit under.
 * Admin content list (`/admin`) uses padded shell without footer; settings keep panel shell.
 */
export default function AppChrome({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const width = widthForPath(usePageLayout(), path);

  const isEditor = path.startsWith("/admin/new") || path.startsWith("/admin/edit");

  const isAdminList = path === "/admin" || path === "/admin/comments";

  const isAdminSettings = path.startsWith("/admin/settings");

  // Two-column pages: sidebar rail fills viewport height below the nav (no footer).
  // Portfolio sub-routes (/projects/notiq, /projects/genuine-dev) keep the normal shell.
  const isPanelPage =
    path === "/blog" ||
    path.startsWith("/blog/") ||
    path === "/projects" ||
    path === "/series" ||
    // A wiki book and its chapters render `DocArticle` behind a `WikiSidebar`,
    // which is the same two-column shape as a blog post — they were the one
    // set of rail pages still being served the footer shell.
    // The `/wiki` index belongs here too: it uses the same `.projects-shell` as
    // /projects and /series, so in the padded shell it took the page gutter *and*
    // the list gutter and sat visibly further in than its siblings.
    path.startsWith("/wiki") ||
    path === "/about" ||
    path === "/now" ||
    path === "/uses" ||
    // Discover is a three-pane page: its columns only align to each other if
    // the shell gives them one fixed height to divide up. Graph is a canvas —
    // every pixel the shell doesn't spend on chrome is more room to lay out in.
    path === "/discover" ||
    path === "/graph";

  const isAuth = path === "/admin/login";

  if (isEditor) {
    return <main className="editor-fullbleed">{children}</main>;
  }

  if (isPanelPage || isAdminSettings) {
    return (
      // `disc-shell` marks the one panel route whose columns stack on small
      // screens — see `_explore.scss`, where it drops the fixed viewport
      // height so the stacked content can scroll instead of being clipped.
      <main
        className={`panel-fullbleed page-w-${width}${path === "/discover" ? " disc-shell" : ""}${
          path === "/graph" ? " graph-shell" : ""
        }`}
      >
        {/* key={path} replays the entrance fade on each route change (opacity only —
            a transform here would break position:fixed chrome). */}
        <div key={path} className="panel-stage route-fade">{children}</div>
      </main>
    );
  }

  if (isAdminList) {
    return (
      <main className={`shell page page-w-${width}`}>
        <div key={path} className="route-fade">{children}</div>
      </main>
    );
  }

  if (isAuth) {
    return <main className="auth-fullbleed">{children}</main>;
  }

  return (
    <>
      <main className={`shell page page-w-${width}`}>
        <div key={path} className="route-fade">{children}</div>
      </main>
      <Footer />
    </>
  );
}
