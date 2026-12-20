"use client";

import { useEffect, useState } from "react";
import { adminGetAiFeatures } from "../admin/client";

let known: boolean | null = null;
let pending: Promise<boolean> | null = null;

/** Whether the owner has switched the assistant on in Settings → AI. Asked once per page load and shared by every button. */
function ask(): Promise<boolean> {
  pending ??= adminGetAiFeatures()
    .then((features) => features.features.some((feature) => feature.feature === "agent" && feature.on))
    .catch(() => false)
    .then((on) => {
      known = on;
      return on;
    });
  return pending;
}

/** True once the assistant is known to be on; false while it is not known yet, so nothing flashes in and out. */
export function useAssistantOn(): boolean {
  const [on, setOn] = useState(known ?? false);
  useEffect(() => {
    let alive = true;
    void ask().then((value) => alive && setOn(value));
    return () => {
      alive = false;
    };
  }, []);
  return on;
}
