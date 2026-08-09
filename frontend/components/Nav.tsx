"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { getToken } from "../lib/auth";
import { isSectionActive, layoutStyle, visibleSections } from "../lib/navbar";
import { useNavbarConfig } from "../lib/useNavbarConfig";
import { usePageLayout } from "../lib/usePageLayout";
import MobileNav, { type MobileNavLink } from "./MobileNav";
import NavbarCluster from "./navbar/NavbarCluster";
import { NavbarProviders } from "./navbar/NavbarProviders";
import { TypewriterBrand } from "./TypewriterBrand";
import { useHideNavOnScroll } from "../hooks/useHideNavOnScroll";

export default function Nav({ brand }: { brand?: string }) {
  const path = usePathname();
  const settings = useNavbarConfig();
  const { layout } = settings;
  // The bar's own measure, set alongside the page widths in Settings → Layout.
  const navWidth = usePageLayout().nav;
  useHideNavOnScroll(path, layout.hideOnScroll);
  const onAdmin = path.startsWith("/admin");
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const sync = () => setIsAdmin(!!getToken());
    sync();
    window.addEventListener("auth-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("auth-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, [path]);

  const showAdminEntry = isAdmin && layout.adminEntry !== "hidden";
  const adminAsLink = showAdminEntry && layout.adminEntry === "link";

  const links: MobileNavLink[] = [
    ...visibleSections(settings).map((section) => ({
      href: section.href,
      label: section.label,
      active: isSectionActive(section.id, path),
      tint: section.tint,
    })),
    ...(showAdminEntry ? [{ href: "/admin", label: "Admin ✦", active: onAdmin, admin: true }] : []),
  ];
  // The mobile sheet always lists admin as a link — the sheet has no CTA slot.
  const sectionLinks = adminAsLink ? links : links.filter((link) => !link.admin);

  return (
    <header className="nav">
      <NavbarProviders>
        <nav className={`nav-inner nav-w-${navWidth}`} style={layoutStyle(layout) as CSSProperties}>
          <Link className="logo" href="/" aria-label={`${brand ?? "genuine.dev"} home`}>
            <TypewriterBrand brand={brand} />
          </Link>

          <div className={`nav-links links-${layout.linkStyle}`}>
            {sectionLinks.map((link) => (
              <Link
                key={link.href}
                className={`nlink${link.admin ? " admin" : ""}${link.active ? " active" : ""}`}
                href={link.href}
                style={link.tint ? ({ "--seg": link.tint } as CSSProperties) : undefined}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <NavbarCluster settings={settings} side="left" pathname={path} admin={onAdmin} />
          <div className="nav-spacer" />
          <NavbarCluster settings={settings} side="right" pathname={path} admin={onAdmin} />

          {showAdminEntry && !adminAsLink && (
            <Link className={`nav-cta${onAdmin ? " active" : ""}`} href="/admin">
              Admin
            </Link>
          )}

          <MobileNav links={links} />
        </nav>
      </NavbarProviders>
    </header>
  );
}
