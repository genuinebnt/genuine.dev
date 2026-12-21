"use client";

import dynamic from "next/dynamic";
import { useSignedIn } from "../../../lib/auth/useSignedIn";

// Loaded after the page and only for a signed-in browser, so a visitor never downloads the panel (docs/redesign board 43, M458).
const AssistantDock = dynamic(() => import("./AssistantDock"), { ssr: false });

/**
 * The assistant's docked panel on every page the owner opens, public or admin. The panel decides for itself whether the assistant is
 * on and whether this page offers it; this only keeps it out of a visitor's browser.
 */
export default function OwnerDock() {
  const signedIn = useSignedIn();
  return signedIn ? <AssistantDock /> : null;
}
