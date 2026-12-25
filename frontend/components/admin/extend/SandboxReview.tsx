"use client";

import Link from "next/link";
import { limitsLine, type SandboxedTool } from "../../../lib/admin/extend";
import { shortHash } from "../../../lib/admin/packs";
import LineIcon from "../../ui/LineIcon";

/**
 * Rung 9 (board A8, plan §58.4): a sandboxed tool is shown to the admin before it is on: what the contract lets it call next to what
 * the module itself imports, its limits, and the pin of the exact file. The switch stays in Settings → Packs and agents.
 */
export function SandboxReview({ tools }: { tools: SandboxedTool[] }) {
  if (tools.length === 0) {
    return (
      <div className="ab-card">
        <span className="ab-k">Nothing to review</span>
        <p>No contract holds a sandboxed tool. The assistant cannot write one yet: there is no authoring toolchain, so a module arrives as a file next to a contract.</p>
      </div>
    );
  }
  return (
    <div className="ab-st">
      {tools.map(({ pack, on, tool, sandbox }) => (
        <div key={tool.name} className="ab-card">
          <div className="ab-row">
            <b>{tool.name}</b>
            <span className="ab-chip">WASM</span>
            <span className="ab-chip v">{tool.audiences.length === 1 && tool.audiences[0] === "admin" ? "Admin only" : tool.audiences.join(" · ")}</span>
            <span className={`ab-chip r ${on ? "g" : ""}`}>{on ? "on" : "off"}</span>
          </div>
          <div className="ab-g ab-g2" style={{ gap: 10 }}>
            <div className="ab-card">
              <span className="ab-k">Capabilities</span>
              {sandbox.allowed.length === 0 ? (
                <p>
                  <span className="ab-chip g">none</span> No network, no files, no host calls.
                </p>
              ) : (
                <div className="ab-list">
                  {sandbox.allowed.map((entry) => (
                    <div key={entry.name}>
                      <span className={`ab-chip ${entry.verb === "write" ? "w" : "g"}`}>{entry.name}</span>
                      <span className="ab-m">
                        {entry.verb} {entry.path}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="ab-card">
              <span className="ab-k">Limits</span>
              <p>
                {limitsLine(sandbox)} · effect {tool.effect}
                {tool.requires_owner ? " · owner only" : ""}
              </p>
            </div>
          </div>
          <div className="ab-list">
            <div>
              <span className={`ab-chip ${sandbox.readable ? "g" : "b"}`}><LineIcon name={sandbox.readable ? "check" : "close"} size={11} /></span>
              <span>{sandbox.readable ? `The module reads as WebAssembly: ${sandbox.bytes} bytes, ${sandbox.exports.length} exports` : "The module file is missing or is not WebAssembly"}</span>
            </div>
            <div>
              <span className={`ab-chip ${sandbox.imports.length === 0 ? "g" : "a"}`}><LineIcon name={sandbox.imports.length === 0 ? "check" : "info"} size={11} /></span>
              <span>{sandbox.imports.length === 0 ? "It imports nothing" : `It imports ${sandbox.imports.join(", ")}; the contract allows only the list above`}</span>
            </div>
            <div>
              <span className="ab-chip">–</span>
              <span>Its tests are not stored with it, so none are shown as passing</span>
            </div>
          </div>
          <small>
            Pack <span className="ab-m">{pack}</span> · file <span className="ab-m">{sandbox.module}</span> · pin <span className="ab-m">{shortHash(sandbox.sha256)}</span>: a file that no longer hashes to it is left out.{" "}
            {on ? "Turn it off" : "Turn it on"} in <Link href="/admin/settings/packs">Settings → Packs and agents</Link>.
          </small>
        </div>
      ))}
    </div>
  );
}
