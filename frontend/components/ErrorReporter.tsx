"use client";

import { useEffect } from "react";
import { reportBrowserError } from "../lib/errorBeacon";

/**
 * Reports uncaught errors and unhandled promise rejections to the site's own error log.
 * Render errors reach the log from the App Router boundary (`app/error.tsx`) instead.
 */
export default function ErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => reportBrowserError(event.error ?? event.message, "window");
    const onRejection = (event: PromiseRejectionEvent) => reportBrowserError(event.reason, "promise");
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
