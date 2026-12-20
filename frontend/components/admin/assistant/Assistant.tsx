"use client";

import Link from "next/link";
import AssistantChat from "./AssistantChat";
import { useAssistantThread } from "./AssistantProvider";
import { HeaderPlace } from "../../header/HeaderPlace";

/** The Assistant page: the open conversation, full width, with its title bar and the history of the others. */
export default function Assistant() {
  const { thread, historyOpen, setHistoryOpen, newChat, busy, turns } = useAssistantThread();
  return (
    <div className="ag-page">
      <HeaderPlace here="Assistant" />
      <AssistantChat
        header={
          <div className="hd">
            <button type="button" className="hbtn" aria-expanded={historyOpen} onClick={() => setHistoryOpen(!historyOpen)}>
              ☰ History
            </button>
            <b className="ttl">{thread?.title ?? "New chat"}</b>
            <span className="sp" />
            <Link className="hbtn" href="/admin/assistant/inbox">
              Inbox
            </Link>
            <Link className="hbtn" href="/admin/assistant/memory">
              Memory
            </Link>
            <span className="ag-cnt">Reads your published posts. It cannot change, publish or send anything.</span>
            <button type="button" className="hbtn go" onClick={newChat} disabled={busy || turns.length === 0}>
              New chat
            </button>
          </div>
        }
      />
    </div>
  );
}
