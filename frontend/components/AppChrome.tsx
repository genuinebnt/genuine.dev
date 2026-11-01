"use client";

import { usePathname } from "next/navigation";
import { usePageLayout } from "../lib/usePageLayout";
import { widthForPath } from "../lib/pageLayout";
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
 * Admin content list (`/admin`) uses padded shell without footer; settings keep panel shell.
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

  const isAdminList = path === "/admin" || path === "/admin/comments";

  const isAdminSettings = path.startsWith("/admin/settings");

  // Two-column pages: sidebar rail fills viewport height below the nav (no footer).
  const isPanelPage =
    path === "/writing" ||
    path === "/series";

  // Discover's frame keeps the owner's page width and the footer, unlike the full-width frame pages below.
  const isWidthCappedFramePage = path === "/discover";

  // Redesigned reading pages draw their own `ly-page` frame (`_reading-kit.scss`), so
  // the shell adds nothing around them. Only Home and posts end with the footer.
  const isFramePage = path === "/topics" || path.startsWith("/topics/");

  if (isFramePage) {
    const hasFooter = path === "/" || path.startsWith("/writing/");
    return (
      <>
        <main id="main" className="ly-main">{children}</main>
        {hasFooter && footer}
      </>
    );
  }

  // The graph is a canvas edge to edge, with its panels floating over it.
  if (path === "/graph") {
    return <main id="main" className="graph-main">{children}</main>;
  }

  // Pages drawn on the redesign's page frame: full width under the header, the page renders `.ly-page` itself.
  // Only the Main and Post boards end with the footer.
  const isFramePage = path.startsWith("/writing/") || path.startsWith("/wiki");
  if (isFramePage) {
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

  if (isPanelPage || isAdminSettings) {
    return (
      <main className={`panel-fullbleed page-w-${width}`}>
        {/* key={path} replays the entrance fade on each route change (opacity only —
            a transform here would break position:fixed chrome). */}
        <div key={path} className="panel-stage route-fade">{children}</div>
      </main>
    );
  }

  if (isWidthCappedFramePage) {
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
