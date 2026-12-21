"use client";

import { useRef, type ReactNode } from "react";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";
import { PULL_READY } from "../../lib/pullToRefresh";
import AgentMark, { type AgentMarkState } from "./AgentMark";

const MARK: Record<string, AgentMarkState> = { idle: "idle", pulling: "idle", ready: "idle", refreshing: "thinking", done: "done", failed: "needs-you" };

const WORDS: Record<string, string> = { ready: "Let go to refresh", refreshing: "Refreshing", done: "Up to date", failed: "Couldn’t refresh. Pull to try again" };

/**
 * Wraps a live list so a pull down from its top refreshes it (board 33, M344); touch only. The ✦ mark is the spinner and uses
 * its own states (M276): it turns as it is pulled, shimmers while the refresh runs and ticks when it is done. Never wrap the reader or Home.
 */
export default function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { phase, distance } = usePullToRefresh(root, onRefresh);
  const shown = phase !== "idle";
  return (
    <div ref={root} className="k-ptr" data-tile="pull-to-refresh" data-phase={phase}>
      <div className="k-ptr-mark" aria-hidden={!shown} style={{ opacity: shown ? Math.min(1, distance / (PULL_READY / 2)) : 0, transform: `translate(-50%, ${distance - 36}px) rotate(${distance * 3}deg)` }}>
        <AgentMark state={MARK[phase]} />
      </div>
      <span className="k-ptr-live" role="status">
        {WORDS[phase] ?? ""}
      </span>
      <div className="k-ptr-body" style={{ transform: distance ? `translateY(${distance}px)` : undefined }}>
        {children}
      </div>
    </div>
  );
}
