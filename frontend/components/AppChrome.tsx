"use client";

import { usePathname } from "next/navigation";
import { isLibraryRoute } from "../lib/library";
import { HeaderPlaceProvider } from "./header/HeaderPlace";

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
    <HeaderPlaceProvider>
      {header}
      <PageChrome footer={footer}>{children}</PageChrome>
    </HeaderPlaceProvider>
  );
}

/**
 * Chooses page chrome by route.
 *
 * Panel pages (`panel-fullbleed`) fill the viewport height below the nav. How wide
 * pages run is the owner's "Index pages" width (Settings → Appearance → Layout),
 * which the boot script sets as `--page-w-index`; the graph, the editor and the
 * Library boards are canvases and always fill the window.
 *
 * Frame pages (Home, posts, wiki, series, topics) draw the redesign's page frame edge
 * to edge. 404 uses padded shell + footer. `/writing` is a panel page. Comments use
 * the padded shell without a footer; Settings is a frame page without one.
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

  const isAdminList = path === "/admin/comments";

  // Two-column pages: sidebar rail fills viewport height below the nav (no footer).
  const isPanelPage = path === "/writing";

  // Pages built on the redesign's page frame (`.ly-page`), which brings its own
  // gutters: the shell around them only sets the width.
  const isSettings = path.startsWith("/admin/settings");
  const isWidthCappedFramePage = path === "/discover" || isSettings;

  // Analytics is the board's own page frame, edge to edge with no footer.
  if (path.startsWith("/admin/analytics")) {
    return <main id="main">{children}</main>;
  }

  // The graph is a canvas edge to edge, with its panels floating over it.
  if (path === "/graph") {
    return <main id="main" className="graph-main">{children}</main>;
  }

  // The Library and Calendar boards are drawn edge to edge with no footer.
  if (isLibraryRoute(path)) {
    return <main id="main" className="board-main">{children}</main>;
  }

  // Pages drawn on the redesign's page frame: full width under the header, the page renders `.ly-page` itself.
  // Only the Main and Post boards end with the footer.
  const isFullWidthFramePage =
    path === "/" ||
    path.startsWith("/writing/") ||
    path.startsWith("/wiki") ||
    path === "/series" ||
    path.startsWith("/series/") ||
    path === "/topics" ||
    path.startsWith("/topics/");
  if (isFullWidthFramePage) {
    const hasFooter = path === "/" || path.startsWith("/writing/");
    return (
      <>
        <main id="main" className="ly-main">
          {children}
        </main>
        {hasFooter && footer}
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

  if (isWidthCappedFramePage) {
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

  if (isAdminList) {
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
