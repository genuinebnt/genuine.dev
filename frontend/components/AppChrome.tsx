"use client";

import { usePathname } from "next/navigation";
import Footer from "./Footer";

/**
 * Chooses page chrome by route.
 *
 * Panel pages (`panel-fullbleed`) fill the viewport below the nav edge-to-edge,
 * matching the mockup `.win` shells (fixed sidebar rails + full-width content).
 * The admin editor stays true edge-to-edge (`editor-fullbleed`).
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
    path === "/about" ||
    path === "/now" ||
    path === "/uses";

  const isAuth = path === "/admin/login";

  if (isEditor) {
    return <main className="editor-fullbleed">{children}</main>;
  }

  if (isPanelPage || isAdminSettings) {
    return (
      <main className="panel-fullbleed">
        {/* key={path} replays the entrance fade on each route change (opacity only —
            a transform here would break position:fixed chrome). */}
        <div key={path} className="panel-stage route-fade">{children}</div>
      </main>
    );
  }

  if (isAdminList) {
    return (
      <main className="shell page">
        <div key={path} className="route-fade">{children}</div>
      </main>
    );
  }

  if (isAuth) {
    return <main className="auth-fullbleed">{children}</main>;
  }

  return (
    <>
      <main className="shell page">
        <div key={path} className="route-fade">{children}</div>
      </main>
      <Footer />
    </>
  );
}
