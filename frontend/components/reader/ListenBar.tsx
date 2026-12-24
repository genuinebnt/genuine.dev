"use client";

import { ProgressLine } from "../ui/ProgressLine";
import IconButton from "../ui/IconButton";
import type { ReadAloud } from "../post/useSpeech";

/** What a phone keeps on the page while the article is read aloud (Refresh board 55): pause, how much is left, the way back to the full panel, and stop. */
export function ListenBar({ listen, onOpen }: { listen: ReadAloud; onOpen: () => void }) {
  return (
    <div className="rdr-player" role="group" aria-label="Listening">
      <IconButton label={listen.playing ? "Pause" : "Play"} onClick={listen.toggle}>
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          {listen.playing ? <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" /> : <path d="M4.5 2.5v11l9-5.5z" />}
        </svg>
      </IconButton>
      <button type="button" className="at" aria-haspopup="dialog" onClick={onOpen}>
        <b>{listen.playing ? "Listening" : "Paused"}</b>
        <span>
          {listen.minutesLeft} min to hear, {listen.speed}×
        </span>
      </button>
      <IconButton label="Stop listening" className="shut" onClick={listen.close}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="m4 4 8 8M12 4l-8 8" />
        </svg>
      </IconButton>
      <ProgressLine percent={listen.count > 0 ? (listen.index / listen.count) * 100 : 0} />
    </div>
  );
}
