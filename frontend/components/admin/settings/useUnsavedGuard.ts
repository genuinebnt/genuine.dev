"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLayer } from "../../../hooks/useLayer";
import { leavingTo } from "../../../lib/editor/leaveGuard";
import { closeAllLayers } from "../../../lib/layerHistory";
import { useConfirm } from "../../ui/ConfirmDialog";

/**
 * Asks before unsaved settings are left behind, whichever way out is taken: any link on the page (the sections, the dock, the header,
 * a dock pill that was dragged), Back, and closing the tab.
 */
export function useUnsavedGuard(unsaved: boolean) {
  const router = useRouter();
  const confirm = useConfirm();
  const [asking, setAsking] = useState(false);
  /** The owner has said yes: nothing on the way out asks again. */
  const leaving = useRef(false);

  const mayLeave = useCallback(async () => {
    const leave = await confirm({
      title: "Leave without saving?",
      body: "This section has changes that are not saved yet.",
      confirmLabel: "Discard changes",
      cancelLabel: "Keep editing",
      danger: true,
    });
    leaving.current = leave;
    return leave;
  }, [confirm]);

  // Back is asked about by standing in its way: while something is unsaved the page has a history entry of its own on top.
  useLayer(unsaved && !asking, () => {
    if (leaving.current) return;
    setAsking(true);
    void mayLeave().then(async (leave) => {
      await closeAllLayers();
      if (leave) router.back();
      else setAsking(false);
    });
  });

  useEffect(() => {
    if (!unsaved) return;
    // In the capture phase, before the link's own handler moves the app.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || leaving.current) return;
      const to = leavingTo(event, { href: link.getAttribute("href"), target: link.getAttribute("target"), download: link.hasAttribute("download") }, new URL(window.location.href));
      if (!to) return;
      event.preventDefault();
      event.stopPropagation();
      void mayLeave().then(async (leave) => {
        if (!leave) return;
        // The dialog, and any sheet the link was in, are out of the history before the new page goes into it.
        await closeAllLayers();
        router.push(to);
      });
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!leaving.current) event.preventDefault();
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [unsaved, mayLeave, router]);
}
