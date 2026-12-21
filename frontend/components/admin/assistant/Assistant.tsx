"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useViewport } from "../../../hooks/useViewport";
import { exportFileName, transcriptMarkdown } from "../../../lib/agent/chatText";
import AssistantChat, { HISTORY_BESIDE_MIN } from "./AssistantChat";
import { useAssistantThread } from "./AssistantProvider";
import { HeaderPlace } from "../../header/HeaderPlace";

const HISTORY_KEY = "genuine:assistant.history";

function download(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

/**
 * The Assistant page: the open conversation, full width, with its title bar. On a wide window the history sits beside the chat and
 * starts open (the owner's choice is remembered); on a narrow one it opens over the chat from the title bar.
 */
export default function Assistant() {
  const { thread, historyOpen, setHistoryOpen, newChat, busy, turns } = useAssistantThread();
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

  const toggleHistory = () => {
    if (wide) window.localStorage.setItem(HISTORY_KEY, historyOpen ? "closed" : "open");
    setHistoryOpen(!historyOpen);
  };

  const title = thread?.title ?? "New chat";
  return (
    <div className="ag-page">
      <HeaderPlace here="Assistant" />
      <AssistantChat
        header={
          <div className="hd">
            <button type="button" className="hbtn" aria-expanded={historyOpen} onClick={toggleHistory}>
              ☰ History
            </button>
            <b className="ttl">{title}</b>
            <span className="sp" />
            <Link className="hbtn" href="/admin/assistant/inbox">
              Inbox
            </Link>
            <Link className="hbtn" href="/admin/assistant/memory">
              Memory
            </Link>
            <span className="ag-cnt">Reads your published posts. It cannot change, publish or send anything.</span>
            <button
              type="button"
              className="hbtn export"
              disabled={turns.length === 0}
              onClick={() =>
                download(
                  exportFileName(title),
                  transcriptMarkdown(
                    title,
                    turns.map((turn) => ({ role: turn.role, text: turn.role === "me" ? turn.text : turn.view.text })),
                  ),
                )
              }
            >
              Export
            </button>
            <button
              type="button"
              className="hbtn go"
              onClick={() => {
                newChat();
                if (!wide) setHistoryOpen(false);
              }}
              disabled={busy || turns.length === 0}
            >
              New chat
            </button>
          </div>
        }
      />
    </div>
  );
}
