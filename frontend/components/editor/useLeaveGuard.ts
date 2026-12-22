"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { leavingTo } from "../../lib/editor/leaveGuard";
import { closeAllLayers } from "../../lib/layerHistory";
import { showToast } from "../../lib/toast";
import { useConfirm } from "../ui/ConfirmDialog";

export type LeaveGuard = {
  /** Whether the editor holds typing the server does not have. */
  unsaved: () => boolean;
  /** Writes the copy on this device; true when there was something to keep. */
  keepCopy: () => boolean;
  /** Whether the server keeps this document's typing by itself: every document but a new one. */
  autosaves: boolean;
  /** Saves now, a live post's text to its working copy; false when it did not go through. */
  save: () => Promise<boolean>;
};

/**
 * Keeps typing from being lost when the owner moves on inside the app, which `beforeunload` never sees: what the server can
 * keep is saved first, a new document stops the move to ask, and however the editor goes its copy is kept here.
 */
export function useLeaveGuard(guard: LeaveGuard): { leave: (to: string) => void } {
  const router = useRouter();
  const confirm = useConfirm();
  const latest = useRef(guard);
  useLayoutEffect(() => {
    latest.current = guard;
  });

  const leave = useCallback(
    async (to: string) => {
      const { unsaved, autosaves, save } = latest.current;
      if (!unsaved() || (autosaves && (await save()))) return router.push(to);
      const why = autosaves ? "It could not be saved just now." : "It is saved only when you save it.";
      if (!(await confirm({ title: "Leave without saving?", body: `${why} A copy stays on this device and is offered when you come back.`, confirmLabel: "Leave", cancelLabel: "Keep editing" }))) return;
      // The dialog holds a history entry of its own; popped after the move, it would take the owner straight back.
      await closeAllLayers();
      router.push(to);
    },
    [router, confirm],
  );

  useEffect(() => {
    const keep = () => void latest.current.keepCopy();
    window.addEventListener("pagehide", keep);
    return () => {
      window.removeEventListener("pagehide", keep);
      // A palette row, a shortcut or Back leaves without a link click: the copy is kept and the owner is told.
      if (latest.current.keepCopy() && !latest.current.autosaves) {
        showToast({ tone: "info", text: "Your unsaved changes are kept on this device", detail: "Open the post again to restore them." });
      }
    };
  }, []);

  // In the capture phase, so the link's own handler has not moved the app yet.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.closest('[contenteditable="true"]') || !latest.current.unsaved()) return;
      const to = leavingTo(event, { href: link.getAttribute("href"), target: link.getAttribute("target"), download: link.hasAttribute("download") }, new URL(window.location.href));
      if (!to) return;
      event.preventDefault();
      event.stopPropagation();
      void leave(to);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [leave]);

  return { leave: useCallback((to: string) => void leave(to), [leave]) };
}
