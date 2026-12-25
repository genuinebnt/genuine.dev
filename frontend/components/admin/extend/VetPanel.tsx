"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useState } from "react";
import { adminVet, vetBody, VET_TONE, type VetKind, type VetReport } from "../../../lib/admin/extend";
import { failureReason } from "../../../lib/admin/client";
import LineIcon from "../../ui/LineIcon";

const MARK = { pass: "check", warn: "alert", fail: "close", skipped: "minus" } as const;

/**
 * Rung 8 (board A8, plan §58.3): something found on the web is read by code before the assistant may even propose it.
 * Nothing is fetched, mounted or installed here; the owner pastes what they found and gets the checks, the pin and a verdict per tool.
 */
export function VetPanel() {
  const [kind, setKind] = useState<VetKind>("skill");
  const [name, setName] = useState("");
  const [source, setSource] = useState("");
  const [licence, setLicence] = useState("");
  const [text, setText] = useState("");
  const [report, setReport] = useState<VetReport | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    const body = vetBody({ kind, name, source, licence, text });
    if (typeof body === "string") {
      setProblem(body);
      setReport(null);
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      setReport(await adminVet(body));
    } catch (error) {
      setProblem(failureReason(error, "The checker could not be reached."));
      setReport(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ab-st">
      <div className="k-fld">
        <span className="k-fld-l">What did you find</span>
        <div className="k-seg" role="radiogroup" aria-label="What did you find">
          {(["skill", "server"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={kind === option}
              className={kind === option ? "on" : ""}
              onClick={() => {
                setKind(option);
                setReport(null);
                setProblem(null);
              }}
            >
              {option === "skill" ? "A skill" : "A server"}
            </button>
          ))}
        </div>
      </div>
      <div className="ab-g ab-g2" style={{ gap: 10 }}>
        <div className="k-fld">
          <label className="k-fld-l" htmlFor="vet-name">
            Name
          </label>
          <input id="vet-name" className="k-inp mono" placeholder="changelog-writer" value={name} onChange={(event) => setName(event.target.value)} {...fieldProps("code")} />
        </div>
        <div className="k-fld">
          <label className="k-fld-l" htmlFor="vet-licence">
            Licence it states
          </label>
          <input id="vet-licence" className="k-inp mono" placeholder="MIT" value={licence} onChange={(event) => setLicence(event.target.value)} {...fieldProps("code")} />
        </div>
      </div>
      <div className="k-fld">
        <label className="k-fld-l" htmlFor="vet-source">
          Where you found it
        </label>
        <input id="vet-source" className="k-inp mono" placeholder="https://github.com/…" value={source} onChange={(event) => setSource(event.target.value)} {...fieldProps("url")} />
      </div>
      <div className="k-fld">
        <label className="k-fld-l" htmlFor="vet-text">
          {kind === "skill" ? "The skill's text" : "What the server's tools/list returned"}
        </label>
        <textarea
          id="vet-text"
          className="k-inp mono"
          rows={7}
          placeholder={kind === "skill" ? "Paste the Markdown" : '{ "tools": [ { "name": "…", "inputSchema": { … } } ] }'}
          value={text}
          onChange={(event) => setText(event.target.value)}
          {...areaProps("code")}
        />
      </div>
      <div className="ab-btns">
        <button type="button" className="ab-btn pri sm" disabled={busy} onClick={run}>
          {busy ? "Reading it…" : "Vet it"}
        </button>
      </div>
      <div className={`ab-card${report?.blocked || problem ? " w" : ""}`} aria-live="polite">
        <div className="ab-row">
          <span className={`ab-k${report?.blocked ? " b" : ""}`}>Vetting</span>
          {report && <span className={`ab-chip ${report.blocked ? "b" : "g"}`}>{report.blocked ? "blocked · may not be proposed" : "may be proposed"}</span>}
        </div>
        {problem && <p>{problem}</p>}
        {!problem && !report && <p>Nothing is fetched, mounted or installed. You paste what you found, code reads it, and the result is a report.</p>}
        {report && (
          <>
            <div className="ab-list">
              {report.checks.map((check, index) => (
                <div key={index}>
                  <span className={`ab-chip ${VET_TONE[check.state]}`}>
                    <LineIcon name={MARK[check.state]} size={11} /> {check.state}
                  </span>
                  <span>{check.text}</span>
                </div>
              ))}
            </div>
            {report.plain.length > 0 && (
              <>
                <span className="ab-k">In plain words</span>
                <div className="ab-list">
                  {report.plain.map((line, index) => (
                    <div key={index}>{line}</div>
                  ))}
                </div>
              </>
            )}
            {report.tools.length > 0 && (
              <div className="ab-list">
                {report.tools.map((tool) => (
                  <div key={tool.name}>
                    <span className="ab-m">{tool.name}</span>
                    <span className={`ab-chip ${!tool.offered ? "b" : tool.flags.length > 0 ? "w" : "g"}`}>{!tool.offered ? "refused" : tool.flags.length > 0 ? "starts off" : "plain read"}</span>
                    <span>{tool.flags.join("; ")}</span>
                  </div>
                ))}
              </div>
            )}
            <small>
              Pin <span className="ab-m">{report.pin.slice(0, 16)}</span>: a later change to what you read would not match it.
            </small>
          </>
        )}
      </div>
    </div>
  );
}
