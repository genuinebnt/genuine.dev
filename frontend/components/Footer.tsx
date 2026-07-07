import Link from "next/link";
import Subscribe from "./Subscribe";

const FOOTER_LINKS = [
  { href: "/blog", label: "Articles" },
  { href: "/projects", label: "Projects" },
  { href: "/series", label: "Series" },
  { href: "/tags", label: "Tags" },
  { href: "/about", label: "About" },
];

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <Subscribe />
        <nav className="footer-nav">
          {FOOTER_LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="footer-meta">
          <div className="footer-meta-left">
            <span>© 2026 genuine·folio</span>
            <a href="/feed.xml">RSS</a>
          </div>
          <span className="footer-meta-right">built with Rust · Next.js</span>
        </div>
      </div>
    </footer>
  );
}
