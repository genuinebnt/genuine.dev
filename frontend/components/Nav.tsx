"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { getToken } from "../lib/auth";
import NavbarTray from "./NavbarTray";
import MobileNav, { type MobileNavLink } from "./MobileNav";
import { TypewriterBrand } from "./TypewriterBrand";
import { useHideNavOnScroll } from "../hooks/useHideNavOnScroll";

export default function Nav({ brand }: { brand?: string }) {
  const path = usePathname();
  useHideNavOnScroll(path);
  const onArticles = path.startsWith("/blog");
  const onSeries = path.startsWith("/series");
  const onProjects = path.startsWith("/projects");
  const onWiki = path.startsWith("/wiki");
  const onGraph = path.startsWith("/graph");
  const onDiscover = path.startsWith("/discover");
  const onAbout = path.startsWith("/about") || path === "/now" || path === "/uses";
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

  // Each section adopts one of the theme's own semantic slots, so the sections stay
  // distinct from each other yet always harmonise with the active theme.
  const links: MobileNavLink[] = [
    { href: "/blog", label: "Articles", active: onArticles, tint: "var(--blue)" },
    { href: "/series", label: "Series", active: onSeries, tint: "var(--purple)" },
    { href: "/projects", label: "Projects", active: onProjects, tint: "var(--green)" },
    { href: "/wiki", label: "Wiki", active: onWiki, tint: "var(--teal)" },
    { href: "/graph", label: "Graph", active: onGraph, tint: "var(--pink)" },
    { href: "/discover", label: "Discover", active: onDiscover, tint: "var(--acc)" },
    { href: "/about", label: "About", active: onAbout, tint: "var(--warn)" },
    ...(isAdmin ? [{ href: "/admin", label: "Admin ✦", active: onAdmin, admin: true }] : []),
  ];

  return (
    <header className="nav">
      <nav className="nav-inner">
        <Link className="logo" href="/" aria-label={`${brand ?? "genuine.dev"} home`}>
          <TypewriterBrand brand={brand} />
        </Link>
        <div className="nav-links">
          {links.map((link) => (
            <Link
              key={link.href}
              className={`npill${link.admin ? " admin" : ""}${link.active ? " active" : ""}`}
              href={link.href}
              style={link.tint ? ({ "--seg": link.tint } as CSSProperties) : undefined}
            >
              {link.label}
            </Link>
          ))}
        </div>
        <div className="nav-spacer" />
        <NavbarTray />
        <MobileNav links={links} />
      </nav>
    </header>
  );
}
