"use client";

import { useEffect } from "react";
import { keepBackupPage } from "../lib/backup/keep";

/**
 * Registers the service worker so the site is installable and readable offline.
 * Skipped in development — an SW intercepting requests fights Next's HMR.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").then(
        () => void keepBackupPage(),
        (err) => console.error("Service worker registration failed", err),
      );
    };
    // Register after load so the SW never competes with the first paint.
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
