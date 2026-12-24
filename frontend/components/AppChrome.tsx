"use client";

import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import { isAssistantScreen } from "../lib/agent/dock";
import { isLibraryRoute } from "../lib/library";
import { isEditorPath, isSeriesPrintPath } from "../lib/navigation";
import { HeaderPlaceProvider } from "./header/HeaderPlace";
import PageTransition from "./motion/PageTransition";
import { useSlowPage } from "./motion/useSlowPage";
import { PageSkeleton } from "./ui/Skeleton";

const SIGN_IN_PATH = "/admin/login";


/** The header and per-route page shell; sign-in is its own full screen (the Login board), and the series print view is a bare book page, each with neither. */
export default function AppChrome({
  children,
  header,
  notice,
  footer,
  dock,
}: {
  children: React.ReactNode;
  header: React.ReactNode;
  notice: React.ReactNode;
  footer: React.ReactNode;
  /** The owner's assistant panel; inside the provider so it can read the page's place for "Looking at". */
  dock: React.ReactNode;
}) {
  const path = usePathname();
  if (path === SIGN_IN_PATH || isSeriesPrintPath(path)) return <main id="main">{children}</main>;
  return (
    <HeaderPlaceProvider>
      {header}
      {notice}
      <PageChrome footer={footer}>{children}</PageChrome>
      {dock}
    </HeaderPlaceProvider>
  );
}

/**
 * Chooses page chrome by route.
 *
 * Frame pages (Home, writing, posts, wiki, series, topics) draw the redesign's page
 * frame edge to edge. Discover and Settings sit in a frame capped at the owner's
 * "Index pages" width (Settings → Appearance → Layout, the boot script's
 * `--page-w-index`). The editor, Analytics and the Library boards are
 * canvases and fill the window. 404 uses the padded shell and footer.
 */
function PageChrome({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const here = usePathname();
  // Not the address: the tabs of a phone's page write their own over it without leaving the page (`PhonePages`).
  const route = useSelectedLayoutSegments().join("/");
  const slowPage = useSlowPage();
  const waitingFor = slowPage?.startsWith("/admin") ? null : slowPage;
  // The skeleton stands in the frame of the page to come, so nothing moves when that arrives.
  const path = waitingFor ?? here;

  const isEditor = isEditorPath(path);
  // Admin pages get the same transition from their own layout, which must stay mounted between them.
  const page = waitingFor ? (
    <PageTransition id={`to ${waitingFor}`}><PageSkeleton path={waitingFor} /></PageTransition>
  ) : path.startsWith("/admin") ? children : <PageTransition id={route}>{children}</PageTransition>;

  // Pages built on the redesign's page frame (`.ly-page`), which brings its own
  // gutters: the shell around them only sets the width.
  const isSettings = path.startsWith("/admin/settings");
  const isQueuePage = path === "/admin/glossary" || path === "/admin/guestbook" || path === "/admin/health";
  const isWidthCappedFramePage = path === "/discover" || isSettings || isQueuePage;

  // Analytics is the board's own page frame, edge to edge with no footer.
  if (path.startsWith("/admin/analytics")) {
    return <main id="main">{page}</main>;
  }

  // The Library, Calendar and Author tools boards are drawn edge to edge with no footer.
  if (isLibraryRoute(path)) {
    return <main id="main" className="board-main">{page}</main>;
  }

  // Pages drawn on the redesign's page frame: full width under the header, the page renders `.ly-page` itself.
  // Only the Main and Post boards end with the footer.
  const isFullWidthFramePage =
    path === "/" ||
    path.startsWith("/writing") ||
    path.startsWith("/wiki") ||
    path === "/series" ||
    path.startsWith("/series/") ||
    path === "/graph" ||
    path === "/topics" ||
    path.startsWith("/topics/");
  if (isFullWidthFramePage) {
    const hasFooter = path === "/" || path.startsWith("/writing/");
    return (
      <>
        <main id="main" className="ly-main">
          {page}
        </main>
        {hasFooter && footer}
      </>
    );
  }

  if (isEditor) {
    return <main id="main" className="editor-fullbleed">{children}</main>;
  }

  if (isWidthCappedFramePage) {
    return (
      <>
        <main id="main" className="frame-main">
          {page}
        </main>
        {/* Admin pages end at their content, as the boards draw them. */}
        {isSettings || isQueuePage ? null : footer}
      </>
    );
  }

  return (
    <>
      <main id="main" className="shell page">
        {page}
      </main>
      {/* The assistant's screens fill the window, so a footer would only sit under the fold. */}
      {isAssistantScreen(path) ? null : footer}
    </>
  );
}
