"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminPacks, type Catalogue } from "../../../lib/admin/packs";
import { LADDER, NEVER, rungStates, sandboxedTools } from "../../../lib/admin/extend";
import { adminWorkflows, type WorkflowList } from "../../../lib/admin/workflows";
import { BriefForm } from "./BriefForm";
import { SandboxReview } from "./SandboxReview";
import { VetPanel } from "./VetPanel";

/**
 * Library → Extend (docs/redesign AgentExtensions, board A8; plan §58): one screen that answers "can the assistant build X?".
 * The state column is read from this site; rungs with no list to read say so.
 */
export default function ExtendPage() {
  const [workflows, setWorkflows] = useState<WorkflowList | null>(null);
  const [packs, setPacks] = useState<Catalogue | null>(null);
  useEffect(() => {
    adminWorkflows().then(setWorkflows, () => undefined);
    adminPacks().then(setPacks, () => undefined);
  }, []);
  const states = rungStates(workflows, packs);
  const changed = packs?.connectors.filter((connector) => connector.state === "changed") ?? [];

  return (
    <div className="c-page">
      <div className="c-wrap">
        <div className="c-title">
          <div>
            <div className="ly-crumb">
              <span>Library</span>
              <i>/</i>
              <span>Extend</span>
            </div>
            <h1 className="c-h1">
              Extend the <em className="rgb">assistant.</em>
            </h1>
          </div>
          <Link className="c-link" href="/admin">
            Library →
          </Link>
        </div>
        <p className="ab-note">
          One screen answers &ldquo;can it build X?&rdquo; The line is fixed: <b>data the app already understands is added live with your approval; code goes through review and CI; the running app is never edited.</b> The switches stay in{" "}
          <Link href="/admin/settings/packs">Settings → Packs and agents</Link>.
        </p>

        <section className="ab-sec">
          <div className="ab-h">
            The ladder <span>every rung shows who approves and how to undo</span>
          </div>
          <div className="ab-tile">
            <div className="ab-st" style={{ padding: 0 }}>
              {/* The roles are written out because a phone lays the rows out as a grid, which drops the ones they come with. */}
              <table className="ab-tbl ab-ladder" role="table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th>It can add</th>
                    <th>You approve</th>
                    <th>Undo</th>
                    <th>State on this site</th>
                  </tr>
                </thead>
                <tbody>
                  {LADDER.map((rung, index) => (
                    <tr key={rung.n} role="row">
                      <td role="cell">{rung.n}</td>
                      <td role="cell">{rung.adds}</td>
                      <td role="cell" data-cap="You approve">
                        {rung.approve}
                      </td>
                      <td role="cell" data-cap="Undo">
                        {rung.undo}
                      </td>
                      <td role="cell">
                        <span className={`ab-chip${states[index].tone ? ` ${states[index].tone}` : ""}`}>{states[index].text}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small>
              <b>Never on any rung:</b> {NEVER}
            </small>
          </div>
        </section>

        <section className="ab-sec">
          <div className="ab-h">
            Rung 7 · A change brief, then a prepared pull request <span>the brief is checked by code; a developer builds it; CI is the gate</span>
          </div>
          <div className="ab-g ab-g21">
            <div className="ab-tile">
              <div className="ab-tag">
                <b>Change brief</b> · one format for every code change
              </div>
              <BriefForm />
              <small>
                <b>The validator is code.</b> An incomplete brief, a reserved verb, or a screen with no board is refused before you hand it over.
              </small>
            </div>
            <div className="ab-dec">
              <b>Where each screen lives</b>
              <ul>
                <li>The ladder and briefs: here, Library → Extend.</li>
                <li>Per-pack and per-tool switches: Settings → Packs and agents.</li>
                <li>
                  <b>Not built yet:</b> mounting or running something that passed vetting, the sandbox trial, rewriting a skill as your own, the assistant writing a sandboxed tool, and the assistant drafting a brief for you.
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="ab-sec">
          <div className="ab-h">
            Rung 8 · Vet something found on the web <span>read by code; nothing is fetched, mounted or run</span>
          </div>
          <div className="ab-tile">
            <VetPanel />
            <small>
              <b>What is not here:</b> the sandbox trial needs the runner, and rewriting a skill as your own is a model task. The report says &ldquo;skipped&rdquo; for the trial rather than passing it.
            </small>
          </div>
        </section>

        <section className="ab-sec">
          <div className="ab-h">
            Rung 9 · Review a sandboxed tool <span>shown in full before an admin&rsquo;s yes; runs only in the sandbox</span>
          </div>
          <div className="ab-tile">
            <SandboxReview tools={sandboxedTools(packs)} />
          </div>
        </section>

        {changed.length > 0 && (
          <section className="ab-sec">
            <div className="ab-h">
              A server&rsquo;s tools changed <span>a changed schema disables it until you look</span>
            </div>
            <div className="ab-card w">
              <div className="ab-list">
                {changed.map((connector) => (
                  <div key={`${connector.domain}/${connector.name}`}>
                    <span className="ab-chip w">changed</span>
                    <span className="ab-m">{connector.name}</span>
                    <span>{connector.detail[0] ?? "its tool list no longer matches the pin"}</span>
                  </div>
                ))}
              </div>
              <p>
                It stays off, and the assistant keeps working without it. See it in <Link href="/admin/settings/packs">Settings → Packs and agents</Link>.
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
