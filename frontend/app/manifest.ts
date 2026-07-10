import type { MetadataRoute } from "next";

/** Web app manifest — served at `/manifest.webmanifest`. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "genuine.dev — systems engineering notes",
    short_name: "genuine.dev",
    description:
      "Portfolio and technical blog on Rust, distributed systems, and the things that break.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0d0f12",
    theme_color: "#0d0f12",
    orientation: "portrait-primary",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Articles", url: "/blog" },
      { name: "Projects", url: "/projects" },
    ],
  };
}
