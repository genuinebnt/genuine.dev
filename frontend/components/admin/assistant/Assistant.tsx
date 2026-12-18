"use client";

import AssistantChat from "./AssistantChat";

/** The Assistant page: the one thread, full width, with its title bar. */
export default function Assistant() {
  return (
    <div className="ag-page">
      <AssistantChat
        header={
          <div className="hd">
            <b>Assistant</b>
            <span className="sp" />
            <span className="ag-cnt">Reads your published posts. It cannot change, publish or send anything.</span>
          </div>
        }
      />
    </div>
  );
}
