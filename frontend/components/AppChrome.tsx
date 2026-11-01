"use client";

import { usePathname } from "next/navigation";
import { usePageLayout } from "../lib/usePageLayout";
import { widthForPath } from "../lib/pageLayout";
import { isLibraryRoute } from "../lib/library";

const SIGN_IN_PATH = "/admin/login";

/** The header and per-route page shell; sign-in is its own full screen (the Login board), with neither. */
export default function AppChrome({
  children,
  header,
  footer,
}: {
  children: React.ReactNode;
  header: React.ReactNode;
  footer: React.ReactNode;
}) {
  const path = usePathname();
  if (path === SIGN_IN_PATH) return <main id="main">{children}</main>;
  return (
    <>
      {header}
      <PageChrome footer={footer}>{children}</PageChrome>
    </>
  );
}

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
 * Home, portfolio case studies, series detail, and 404 use padded shell + footer.
 * `/series` (the index) is a panel page, same as `/projects` — both use the same
 * `.projects-shell` layout, which the footer doesn't fit under.
 * The Library boards (`/admin`, its collections, `/admin/calendar`) run edge to edge without a
 * footer; comments use the padded shell without one; settings keep the panel shell.
 */
function PageChrome({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const path = usePathname();
  const width = widthForPath(usePageLayout(), path);

  const isEditor = path.startsWith("/admin/new") || path.startsWith("/admin/edit");

  const isAdminList = path === "/admin/comments";

  const isAdminSettings = path.startsWith("/admin/settings");

  // Two-column pages: sidebar rail fills viewport height below the nav (no footer).
  const isPanelPage =
    path === "/writing" ||
    path === "/series" ||
    // A wiki book and its chapters render `DocArticle` behind a `WikiSidebar`,
    // which is the same two-column shape as a blog post — they were the one
    // set of rail pages still being served the footer shell.
    // The `/wiki` index belongs here too: it uses the same `.projects-shell` as
    // /projects and /series, so in the padded shell it took the page gutter *and*
    // the list gutter and sat visibly further in than its siblings.
    path.startsWith("/wiki");

  // Pages built on the redesign's page frame (`.ly-page`), which brings its own
  // gutters: the shell around them only sets the width.
  const isFramePage = path === "/discover";

  // The graph is a canvas edge to edge, with its panels floating over it.
  if (path === "/graph") {
    return <main id="main" className="graph-main">{children}</main>;
  }

  // The Library and Calendar boards are drawn edge to edge with no footer.
  if (isLibraryRoute(path)) {
    return <main id="main" className="board-main">{children}</main>;
  }

  // A post draws its own three-column frame with its own measure, so the shell adds no width cap.
  if (path.startsWith("/writing/")) {
    return (
      <>
        <main id="main" className="ly-main">
          {children}
        </main>
        {footer}
      </>
    );
  }

  if (isEditor) {
    return <main id="main" className="editor-fullbleed">{children}</main>;
  }

  if (isPanelPage || isAdminSettings) {
    return (
      <main className={`panel-fullbleed page-w-${width}`}>
        {/* key={path} replays the entrance fade on each route change (opacity only —
            a transform here would break position:fixed chrome). */}
        <div key={path} className="panel-stage route-fade">{children}</div>
      </main>
    );
  }

  if (isFramePage) {
    return (
      <>
        <main id="main" className={`frame-main page-w-${width}`}>
          <div key={path} className="route-fade">{children}</div>
        </main>
        {footer}
      </>
    );
  }

  if (isAdminList) {
    return (
      <main id="main" className={`shell page page-w-${width}`}>
        <div key={path} className="route-fade">{children}</div>
      </main>
    );
  }

  return (
    <>
      <main id="main" className={`shell page page-w-${width}`}>
        <div key={path} className="route-fade">{children}</div>
      </main>
      {footer}
    </>
  );
}
