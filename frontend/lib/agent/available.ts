"use client";

import { useEffect, useSyncExternalStore } from "react";
import { adminGetAiFeatures } from "../admin/client";
import { hasSession } from "../auth/session";
import { createListeners } from "../listeners";

/** What the server last said; null until it has. A question that failed leaves it null, so the next button asks again. */
let on: boolean | null = null;
let asking: Promise<void> | null = null;
const listeners = createListeners({
  start() {
    window.addEventListener("auth-change", onSession);
    window.addEventListener("storage", onSession);
  },
  stop() {
    window.removeEventListener("auth-change", onSession);
    window.removeEventListener("storage", onSession);
  },
});

/** Signing in happens without a reload: what a visitor was shown says nothing about the owner. */
function onSession() {
  if (hasSession() && on === null) void learn();
  listeners.tell();
}

const isOn = () => on === true && hasSession();

function learn(): Promise<void> {
  asking ??= adminGetAiFeatures()
    .then(
      (features) => {
        on = features.features.some((feature) => feature.feature === "agent" && feature.on);
      },
      () => undefined,
    )
    .finally(() => {
      asking = null;
      listeners.tell();
    });
  return asking;
}

/** Asks again after the switch was saved, so every button follows without a reload. */
export async function refreshAssistantOn(): Promise<void> {
  await asking;
  await learn();
}

/**
 * True once the owner is signed in here and the assistant is known to be on (Settings → AI); false while it is not known yet, so
 * nothing flashes in and out. Asked once per page load and shared by every button; a visitor's browser never asks.
 */
export function useAssistantOn(): boolean {
  useEffect(() => {
    if (hasSession() && on === null) void learn();
  }, []);
  return useSyncExternalStore(listeners.subscribe, isOn, () => false);
}
