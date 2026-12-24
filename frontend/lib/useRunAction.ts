"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";
import { editHref } from "./navigation";
import { revealPanelOf } from "./panels";
import type { ShortcutAction } from "./shortcuts";
import { readReadingPrefs, writeReadingPrefs } from "./siteExtras";
import { cycleMode } from "./theme";
import { showToast } from "./toast";

/**
 * Performs a shortcut action. The single-key shortcuts and the ⌘K commands both
 * run through here, so a key and its command can never do different things.
 */
export function useRunAction(): (action: ShortcutAction) => void {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (action: ShortcutAction) => {
      switch (action.kind) {
        case "search": {
          // A page with its own filter (the boards show `/` on it) takes `/`; ⌘K always opens the palette.
          const pageFilter = document.querySelector<HTMLInputElement>("[data-page-filter]");
          if (pageFilter) {
            revealPanelOf(pageFilter);
            pageFilter.focus();
          }
          else window.dispatchEvent(new CustomEvent("open-cmdk"));
          break;
        }
        case "help":
          window.dispatchEvent(new CustomEvent("open-kbd-help"));
          break;
        case "toggle-mode":
          // The step back to system can look the same, and no pointer is on the button to read its tooltip.
          if (cycleMode() === "system") showToast({ text: "System mode", detail: "Light or dark, as your device is." });
          break;
        case "toggle-zen":
          writeReadingPrefs({ focusMode: !readReadingPrefs().focusMode });
          break;
        case "edit-page": {
          const href = editHref(pathname);
          if (href) router.push(href);
          break;
        }
        case "new-post":
          router.push("/admin/new");
          break;
        case "go":
          router.push(action.href);
          break;
      }
    },
    [router, pathname],
  );
}
