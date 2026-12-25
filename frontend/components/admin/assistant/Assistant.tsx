"use client";

import Link from "next/link";
import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState } from "react";
import { useViewport } from "../../../hooks/useViewport";
import { MODES } from "../../../lib/agent/composer";
import { downloadConversation } from "../../../lib/agent/exportChat";
import ClearSessionDialog from "./ClearSessionDialog";
import LineIcon from "../../ui/LineIcon";
import AssistantChat, { HISTORY_BESIDE_MIN } from "./AssistantChat";
import { useAssistantThread } from "./AssistantProvider";
import WayBack from "./WayBack";
import { HeaderPlace } from "../../header/HeaderPlace";

const HISTORY_KEY = "genuine:assistant.history";
/** The Context column, `.ag-ctx`. */
const CONTEXT_WIDTH = 300;

/**
 * The Assistant page: the open conversation, full width, with its title bar. On a wide window the history sits beside the chat and
 * starts open (the owner's choice is remembered); on a narrow one it opens over the chat from the title bar.
 */
export default function Assistant() {
  const { thread, historyOpen, setHistoryOpen, newChat, busy, restoring, turns, mode, rename } = useAssistantThread();
  const [renaming, setRenaming] = useState(false);
  const [refused, setRefused] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const { width } = useViewport();
  const wide = width >= HISTORY_BESIDE_MIN;

  useEffect(() => {
    if (window.innerWidth < HISTORY_BESIDE_MIN) return;
    setHistoryOpen(window.localStorage.getItem(HISTORY_KEY) !== "closed");
  }, [setHistoryOpen]);

  // Narrowing the window would leave the list covering the chat, so it closes.
  useEffect(() => {
    if (!wide) setHistoryOpen(false);
  }, [wide, setHistoryOpen]);

  // Both columns and a readable conversation need a wide window; below that the one asked for last is shown.
  const roomForBoth = width >= HISTORY_BESIDE_MIN + CONTEXT_WIDTH;
  const toggleContext = () => {
    if (!contextOpen && !roomForBoth) setHistoryOpen(false);
    setContextOpen(!contextOpen);
  };

  const toggleHistory = () => {
    if (!historyOpen && !roomForBoth) setContextOpen(false);
    if (wide) window.localStorage.setItem(HISTORY_KEY, historyOpen ? "closed" : "open");
    setHistoryOpen(!historyOpen);
  };

  const title = thread?.title ?? "New chat";
  return (
    <div className="ag-page">
      <HeaderPlace here="Assistant" />
      <AssistantChat
        context={{ open: contextOpen, onClose: () => setContextOpen(false) }}
        header={
          <div className="hd">
            <button type="button" className="hbtn" aria-expanded={historyOpen} onClick={toggleHistory}>
              <LineIcon name="contents" size={14} /> History
            </button>
            {renaming ? (
              <input
                {...fieldProps("text")}
                className="ttl ren"
                aria-label="Conversation name"
                defaultValue={title}
                autoFocus
                onFocus={(event) => event.currentTarget.select()}
                onBlur={() => setRenaming(false)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setRenaming(false);
                  const name = event.currentTarget.value.trim();
                  if (event.key === "Enter" && name) {
                    setRenaming(false);
                    void rename(name).then((kept) => setRefused(!kept));
                  }
                }}
              />
            ) : (
              <b className="ttl" data-new={thread ? undefined : ""} data-tip={thread ? "Double-click to rename" : undefined} onDoubleClick={() => thread && setRenaming(true)}>
                {title}
              </b>
            )}
            <WayBack room="page" />
            {refused && <span className="ag-cnt no">Could not rename.</span>}
            <span className="sp" />
            <Link className="hbtn" href="/admin/assistant/inbox">
              Inbox
            </Link>
            <Link className="hbtn" href="/admin/assistant/memory">
              Memory
            </Link>
            <span className="ag-cnt">{MODES.find((item) => item.id === mode)?.hint}</span>
            <button type="button" className="hbtn" aria-expanded={contextOpen} onClick={toggleContext}>
              Context
            </button>
            <button
              type="button"
              className="hbtn export"
              disabled={turns.length === 0}
              onClick={() => downloadConversation(title, turns)}
            >
              Export
            </button>
            <button type="button" className="hbtn export" disabled={busy || !thread} onClick={() => setClearing(true)}>
              Clear…
            </button>
            <button
              type="button"
              className="hbtn go"
              onClick={() => {
                newChat();
                if (!wide) setHistoryOpen(false);
              }}
              disabled={busy || (turns.length === 0 && !restoring)}
            >
              New chat
            </button>
          </div>
        }
      />
      {clearing && thread && <ClearSessionDialog thread={thread} onExport={() => downloadConversation(title, turns)} onClose={() => setClearing(false)} />}
    </div>
  );
}
