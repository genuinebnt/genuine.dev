"use client";

import dynamic from "next/dynamic";
import { useSignedIn } from "../../../lib/auth/useSignedIn";
import LiveRoute from "../../live/LiveRoute";
import FinishedHost from "./finished/FinishedHost";

// Loaded after the page and only for a signed-in browser, so a visitor never downloads the panel (docs/redesign board 43, M458).
const AssistantDock = dynamic(() => import("./AssistantDock"), { ssr: false });

/**
 * What a signed-in owner gets on every page, public or admin, and a visitor never does: the assistant's panel, which decides for
 * itself whether the assistant is on and offered here, a post read with its waiting changes in it, and public pages that follow the assistant's changes.
 */
export default function OwnerDock() {
  const signedIn = useSignedIn();
  return signedIn ? (
    <>
      <LiveRoute />
      <AssistantDock />
      <FinishedHost />
    </>
  ) : null;
}
