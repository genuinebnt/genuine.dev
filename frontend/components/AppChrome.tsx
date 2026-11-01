"use client";

import { usePathname } from "next/navigation";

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
 * Panel pages (`panel-fullbleed`) fill the viewport height below the nav. How wide
 * pages run is the owner's "Index pages" width (Settings → Appearance → Layout),
 * which the boot script sets as `--page-w-index`; the graph and the editor are
 * canvases and always fill the window.
 *
 * Home, portfolio case studies, series detail, and 404 use padded shell + footer.
 * `/series` (the index) is a panel page, same as `/projects` — both use the same
 * `.projects-shell` layout, which the footer doesn't fit under.
 * Admin lists use the padded shell without the footer; Settings is a frame page.
 */
function PageChrome({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const path = usePathname();

  const isEditor = path.startsWith("/admin/new") || path.startsWith("/admin/edit");

  const isAdminPage = path === "/admin" || path === "/admin/comments";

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
  const isSettings = path.startsWith("/admin/settings") && path !== "/admin/settings/analytics";
  const isFramePage = path === "/discover" || isSettings;

  // The graph is a canvas edge to edge, with its panels floating over it.
  if (path === "/graph") {
    return <main id="main" className="graph-main">{children}</main>;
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

  if (isPanelPage) {
    return (
      <main className="panel-fullbleed">
        {/* key={path} replays the entrance fade on each route change (opacity only —
            a transform here would break position:fixed chrome). */}
        <div key={path} className="panel-stage route-fade">{children}</div>
      </main>
    );
  }

  if (isFramePage) {
    return (
      <>
        <main id="main" className="frame-main">
          <div key={path} className="route-fade">{children}</div>
        </main>
        {/* Admin pages end at their content, as the boards draw them. */}
        {isSettings ? null : footer}
      </>
    );
  }

  if (isAdminPage) {
    return (
      <main id="main" className="shell page">
        <div key={path} className="route-fade">{children}</div>
      </main>
    );
  }

  return (
    <>
      <main id="main" className="shell page">
        <div key={path} className="route-fade">{children}</div>
      </main>
      {footer}
    </>
  );
}
