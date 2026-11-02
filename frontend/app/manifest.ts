import type { MetadataRoute } from "next";
import { DEFAULT_BRAND } from "@/lib/pageTitle";

/** Web app manifest — served at `/manifest.webmanifest`. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: DEFAULT_BRAND,
    short_name: DEFAULT_BRAND,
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
      { name: "Articles", url: "/writing" },
    ],
  };
}
