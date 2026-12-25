"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { insightDoes, type InsightDoes } from "../../lib/admin/insightDoes";
import { leadsHere, type AgentInsight } from "../../lib/admin/insights";
import type { FoldedCard } from "../../lib/admin/useAgentInsights";
import { askAbout } from "../../lib/agent/askAbout";
import { DAY_MS } from "../../lib/dates";
import { Tip } from "../ui/Tip";
import { dropdownKey } from "../ui/menuKeyboard";
import { MenuRow } from "../ui/MenuRow";
import { useFloatingMenu } from "../ui/useFloatingMenu";
import LineIcon from "../ui/LineIcon";

/** What Snooze offers: how long to leave the card alone. */
export const SNOOZE_CHOICES = [
  { days: 1, label: "Tomorrow" },
  { days: 14, label: "In 2 weeks" },
  { days: 30, label: "Next month" },
] as const;

/** "Jan 4": the day a snooze of `days` ends. */
export function snoozeEnds(days: number, from = new Date()): string {
  return new Date(from.getTime() + days * DAY_MS).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const ICONS = {
  ask: <path d="M8 1.8l1.5 3.9 3.9 1.5-3.9 1.5L8 12.6 6.5 8.7 2.6 7.2l3.9-1.5L8 1.8Zm4.2 8.4l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5Z" />,
  why: <path d="M8 7.2v3.6M8 5.1v.1M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8Z" />,
  snooze: <path d="M8 3a5.6 5.6 0 1 0 0 11.2A5.6 5.6 0 0 0 8 3Zm0 2.6v3l2 1.2M3 2.6l2 1.4M13 2.6l-2 1.4" />,
  dismiss: <path d="M4 4l8 8M12 4l-8 8" />,
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/**
 * The card's controls (Refresh board 41, option A): the action as a real button, then Why, Snooze and Dismiss as icon
 * buttons with tooltips. Snooze asks for how long; both answers are sent after a short wait so Undo can cancel them.
 */
export function InsightActions({
  insight,
  why,
  onWhy,
  onAct,
  onDo,
  onSnooze,
  onDismiss,
}: {
  insight: AgentInsight;
  /** Whether the card is showing its facts; the Why button then reads Back. */
  why?: boolean;
  onWhy?: () => void;
  onAct: () => void;
  /** Does what the card offers without leaving the page, for a card that can (`insightDoes`). Without it the button is a link. */
  onDo?: (does: InsightDoes) => Promise<void>;
  /** Without these two the card stays where it is: no other waits to take its place. */
  onSnooze?: (days: number) => void;
  onDismiss?: () => void;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);
  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { placement } = useFloatingMenu({ open, triggerRef, menuRef, onClose: close, minWidth: 210 });

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [open]);

  const onMenuKey = (event: KeyboardEvent) => dropdownKey(event, menuRef.current, () => close(false));

  const does = onDo ? insightDoes(insight) : null;
  const [doing, setDoing] = useState(false);

  return (
    <span className="ins-acts">
      {insight.action && does && onDo && (
        <button
          type="button"
          className="ins-go here"
          aria-busy={doing}
          disabled={doing}
          onClick={() => {
            setDoing(true);
            void onDo(does).finally(() => setDoing(false));
          }}
        >
          {insight.action.label}
        </button>
      )}
      {insight.action && !does && !leadsHere(insight.action.href, pathname) && (
        <Link className="ins-go" href={insight.action.href} onClick={onAct}>
          {insight.action.label}
        </Link>
      )}
      <span className="ins-ibs">
        {insight.ask && (
          <Tip label={`${insight.ask.label} with the assistant`}>
            <button
              type="button"
              className="ins-ib"
              aria-label={`${insight.ask.label} with the assistant`}
              onClick={() => {
                // Drafted, not sent: the owner reads the question and sends it.
                // A card can quote what visitors searched for or wrote.
                askAbout({ id: `insight:${insight.key}`, label: `Insight · ${insight.headline}`, tip: "The card you asked about", text: `The owner asks about this insight card: ${insight.headline} ${insight.body}`, outside: true }, insight.ask?.prompt ?? "");
                onAct();
              }}
            >
              <Icon name="ask" />
            </button>
          </Tip>
        )}
        {onWhy && (
          <Tip label={why ? "Back" : "Why this card"}>
            <button type="button" className={why ? "ins-ib on" : "ins-ib"} aria-pressed={why} onClick={onWhy}>
              <Icon name="why" />
            </button>
          </Tip>
        )}
        {onSnooze && (
          <Tip label="Snooze…">
            <button ref={triggerRef} type="button" className={open ? "ins-ib on" : "ins-ib"} aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
              <Icon name="snooze" />
            </button>
          </Tip>
        )}
        {onDismiss && (
          <Tip label="Dismiss">
            <button type="button" className="ins-ib bad" onClick={onDismiss}>
              <Icon name="dismiss" />
            </button>
          </Tip>
        )}
      </span>
      {open && onSnooze &&
        createPortal(
          <div
            ref={menuLeave}
            className={`k-menu${placement?.flipped ? " up" : ""}`}
            role="menu"
            aria-label="Snooze this card"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, minWidth: placement?.width, width: "max-content", visibility: placement ? "visible" : "hidden" }}
            onKeyDown={onMenuKey}
          >
            {SNOOZE_CHOICES.map((choice) => (
              <MenuRow
                key={choice.days}
                icon="clock"
                note={snoozeEnds(choice.days)}
                onClick={() => {
                  close(false);
                  onSnooze(choice.days);
                }}
              >
                {choice.label}
              </MenuRow>
            ))}
          </div>,
          document.body,
        )}
    </span>
  );
}

const foldedWords = (folded: FoldedCard) => (folded.what === "did" ? folded.said : folded.what === "snooze" ? `Snoozed until ${snoozeEnds(folded.days ?? 14)}` : "Dismissed");

/** The one line an answered card folds into, with the Undo that cancels the answer or takes back what was done. */
export function InsightFolded({ folded, onUndo }: { folded: FoldedCard; onUndo: () => void }) {
  return (
    <div className="ins-done" role="status">
      <LineIcon name="check" size={13} />
      <b>{foldedWords(folded)}</b>
      <button type="button" onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}
