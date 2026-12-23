"use client";

import { useCallback, useEffect, useState } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import { Select } from "@/components/ui/Select";
import { ago } from "../../../lib/agent/time";
import { adminMakeMcpToken, adminMcpTokens, adminRevokeMcpToken, daysLeft, desktopSetting, tokenState, type McpScope, type McpToken } from "../../../lib/admin/mcpTokens";
import { showToast } from "../../../lib/toast";
import { failureWords } from "../../../lib/failureWords";

/**
 * Access tokens for the MCP server (board A12): an outside client such as Claude Desktop reads the documents and leaves
 * suggestions in the inbox. A token is shown once, when it is made.
 */
export function McpPanel() {
  const [tokens, setTokens] = useState<McpToken[] | null>(null);
  const [label, setLabel] = useState("");
  const [scope, setScope] = useState<McpScope>("propose");
  const [days, setDays] = useState("30");
  const [made, setMade] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => adminMcpTokens().then(setTokens).catch(() => setError("The tokens couldn't be loaded.")), []);
  useEffect(() => {
    void load();
  }, [load]);

  async function make() {
    setError(null);
    try {
      const created = await adminMakeMcpToken({ label, scope, days: Number(days) });
      setMade(created.token);
      setLabel("");
      void load();
    } catch (failure) {
      setError(failureWords(failure, "The token couldn't be made."));
    }
  }

  async function revoke(token: McpToken) {
    try {
      await adminRevokeMcpToken(token.id);
      void load();
    } catch {
      setError("That token couldn't be revoked.");
    }
  }

  const copy = (text: string, done: string) =>
    void navigator.clipboard?.writeText(text).then(
      () => showToast({ text: done }),
      () => setError("The browser did not allow copying; select the text instead."),
    );

  return (
    <section className="ly-pn set-pn" aria-label="Connect an outside client">
      <h5 className="ly-pnh">
        <span>Connect an outside client</span>
      </h5>
      <p className="k-cap">
        Claude Desktop, or any MCP client, can read your documents and leave a suggested change in your inbox. It cannot change anything: a suggestion waits for your Accept. Address: <code>/api/mcp</code>
      </p>
      {made && (
        <div className="ab-card" role="status">
          <span className="ab-k">Your token · shown once</span>
          <code className="ab-in" style={{ wordBreak: "break-all" }}>
            {made}
          </code>
          <div className="ab-btns">
            <button type="button" className="ab-btn sm pri" onClick={() => copy(made, "Token copied")}>
              Copy token
            </button>
            <button type="button" className="ab-btn sm ghost" onClick={() => copy(desktopSetting(window.location.origin, made), "Setting copied")}>
              Copy the Claude Desktop setting
            </button>
            <button type="button" className="ab-btn sm ghost" onClick={() => setMade(null)}>
              Done
            </button>
          </div>
          <span className="ab-m">Close this and it is gone. Make a new token if you lose it.</span>
        </div>
      )}
      {tokens?.map((token) => {
        const state = tokenState(token);
        return (
          <div className={`ab-card${state === "live" ? "" : " dim"}`} key={token.id}>
            <div className="ab-row">
              <b>{token.label}</b>
              <span className="ab-chip v">{token.scope === "propose" ? "read and suggest" : "read only"}</span>
              {state === "live" && token.expires_at && <span className="ab-chip r">expires in {daysLeft(token.expires_at)} days</span>}
              {state !== "live" && <span className="ab-chip w r">{state}</span>}
            </div>
            <span className="ab-m">{token.last_used_at ? `Last used ${ago(token.last_used_at)}` : "Never used"}</span>
            {state === "live" && (
              <div className="ab-btns">
                <button type="button" className="ab-btn sm ghost" onClick={() => void revoke(token)}>
                  Revoke
                </button>
              </div>
            )}
          </div>
        );
      })}
      <div className="ab-row" style={{ flexWrap: "wrap" }}>
        <label className="ab-k" htmlFor="mcp-label">
          Name
        </label>
        <input {...fieldProps("text")} id="mcp-label" className="k-inp" maxLength={80} placeholder="Claude Desktop" value={label} onChange={(event) => setLabel(event.target.value)} />
        <Select
          ariaLabel="What it may do"
          value={scope}
          options={[
            { value: "propose", label: "Read and suggest" },
            { value: "read", label: "Read only" },
          ]}
          onChange={(next) => setScope(next as McpScope)}
        />
        <label className="ab-k" htmlFor="mcp-days">
          Days
        </label>
        <input {...fieldProps("number")} id="mcp-days" className="k-inp" value={days} onChange={(event) => setDays(event.target.value)} />
        <button type="button" className="ab-btn sm pri" disabled={!label.trim()} onClick={() => void make()}>
          Make token
        </button>
      </div>
      {error && (
        <p className="pk-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
