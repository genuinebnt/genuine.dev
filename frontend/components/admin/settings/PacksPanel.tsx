"use client";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useEffect, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import ReachPanel from "./ReachPanel";
import ServersPanel from "./ServersPanel";
import { SkillsPanel } from "./SkillsPanel";
import { ShareSelect, Switch } from "./controls";
import Disclosure from "../../ui/Disclosure";
import { usePhone } from "../../../lib/phone";
import {
  adminPacks,
  adminReloadPacks,
  reloadLine,
  type ReloadReport,
  adminToolUsage,
  usageByTool,
  usageWords,
  adminApproveTool,
  adminSwitchPack,
  shortHash,
  adminSwitchTool,
  agentsFor,
  connectorWords,
  effectWords,
  quotaWords,
  tierRange,
  toolCount,
  type Catalogue,
  type ConnectorState,
  type Pack,
  type PackConnector,
} from "../../../lib/admin/packs";
import ErrorNote from "../../ui/ErrorNote";

const STATE_COLOUR: Record<ConnectorState, string> = {
  ready: "var(--grn)",
  not_tried: "var(--dim)",
  unavailable: "var(--bad)",
  changed: "var(--warn)",
};

/** Settings → Packs and agents (docs/redesign Agent board, "Settings · AI · Packs and agents"): what the assistant is built from. */
export default function PacksPanel() {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const confirm = useConfirm();

  const [reloaded, setReloaded] = useState<ReloadReport | null>(null);

  const [usage, setUsage] = useState<Map<string, number>>(new Map());

  const load = () => adminPacks().then(setCatalogue, () => setError("Couldn't load the packs."));
  useEffect(() => {
    load();
    // The counts are a nicety: without them the rows read "not used", so a failed fetch says nothing rather than a wrong thing.
    adminToolUsage().then((rows) => setUsage(usageByTool(rows)), () => undefined);
  }, []);

  const reloadNote = !reloaded
    ? null
    : reloaded.folder === null
      ? "No extra packs folder is set, so there is nothing to read."
      : reloaded.packs.every((row) => row.status === "unchanged")
        ? "Nothing changed in the extra packs."
        : null;

  async function reload() {
    setBusy("reload");
    setError(null);
    try {
      setReloaded(await adminReloadPacks());
      await load();
    } catch (err) {
      setError(failureReason(err, "The packs folder was not read again."));
    } finally {
      setBusy(null);
    }
  }

  async function switchPack(name: string, on: boolean) {
    setBusy(name);
    setError(null);
    try {
      await adminSwitchPack(name, on);
      await load();
    } catch (err) {
      setError(failureReason(err, "The switch was not saved."));
    } finally {
      setBusy(null);
    }
  }

  async function approveTool(connector: PackConnector, tool: string, hash: string) {
    const ok = await confirm({
      title: `Approve the new schema of ${tool}?`,
      body: `${connector.origin} now describes ${tool} differently (${shortHash(hash)}). Approving lets the assistant call it with that description. Only approve what you have read on the server's side.`,
      confirmLabel: "Approve",
    });
    if (!ok) return;
    setBusy(`${connector.name}/${tool}`);
    setError(null);
    try {
      await adminApproveTool(connector, tool, hash);
      await load();
    } catch (err) {
      setError(failureReason(err, "Not approved. The server may have changed it again; reload and look."));
    } finally {
      setBusy(null);
    }
  }

  async function switchTool(name: string, on: boolean, percent?: number) {
    setBusy(name);
    setError(null);
    try {
      await adminSwitchTool(name, on, percent);
      await load();
    } catch (err) {
      setError(failureReason(err, "The switch was not saved."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Agents are data, tools come in packs</span>
        </h5>
        <p className="pk-why">
          <b>An agent may use only what its definition lists.</b> A pack names the capabilities it needs; if one is missing the app says so at start, not
          in the middle of a run. Tier ceilings come from your policy, and an agent definition cannot raise its own. This page shows what was loaded when the app started. A switch takes a pack&rsquo;s tools away from your own assistant from its next run; the visitors&rsquo; assistant is not affected.
        </p>
        <div className="pk-add-actions">
          <button type="button" className="k-btn" disabled={busy === "reload"} onClick={() => void reload()}>
            {busy === "reload" ? "Reading…" : "Reload extra packs"}
          </button>
          <span className="pk-meta">Reads the extra packs folder again. Runs already going are not touched.</span>
        </div>
        {reloadNote && (
          <p className="pk-why" role="status">
            {reloadNote}
          </p>
        )}
        {reloaded && reloaded.packs.some((row) => row.status !== "unchanged") && (
          <ul className="pk-list" aria-label="What the reload came to">
            {reloaded.packs
              .filter((row) => row.status !== "unchanged")
              .map((row) => {
                const line = reloadLine(row);
                return (
                  <li key={row.pack} className="pk-row">
                    <span className="pk-name">{line.label}</span>
                    <span className="pk-meta">{line.detail}</span>
                  </li>
                );
              })}
          </ul>
        )}
        {error && (
          <ErrorNote>
            {error}
          </ErrorNote>
        )}
      </section>

      {catalogue && catalogue.refused.length > 0 && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>Not accepted</span>
          </h5>
          <p className="pk-why">These extra packs were found and left out. Nothing in them runs.</p>
          <ul className="pk-refused">
            {catalogue.refused.map((item) => (
              <li key={item.name}>
                <b>{item.name}</b> <span>{item.why}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {catalogue && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>Packs</span>
            <span className="pk-count">{catalogue.packs.length}</span>
          </h5>
          <div className="pk-grid">
            {catalogue.packs.map((pack) => (
              <PackCard key={pack.name} pack={pack} usage={usage} busy={busy === pack.name} busyTool={busy} onSwitch={(on) => switchPack(pack.name, on)} onSwitchTool={switchTool} />
            ))}
          </div>
        </section>
      )}

      {catalogue && <SkillsPanel />}

      {catalogue && <ReachPanel />}

      {catalogue && (
        <ServersPanel fromPacks={catalogue.connectors.length} onChange={() => void load()}>
          {catalogue.connectors.length > 0 && (
            <>
              <p className="pk-why">
                From your folder of packs. A pack reaches a server only through a connector it names, for the audiences it lists. A tool whose schema no longer matches the one in the pack stays off until the
                pack is updated.
              </p>
              <ul className="pk-list">
                {catalogue.connectors.map((connector) => (
                  <li key={`${connector.domain}/${connector.name}`} className="pk-row">
                    <span className="pk-name">
                      {connector.domain} · {connector.name}
                    </span>
                    <span className="pk-meta">
                      {connector.kind === "mcp" ? `MCP, ${connector.pinned} pinned` : "web API"} · {connector.origin} · for {connector.audiences.join(", ")}
                    </span>
                    <span className="k-tp" style={{ "--c": STATE_COLOUR[connector.state] } as React.CSSProperties}>
                      {connectorWords(connector)}
                    </span>
                    {connector.state === "changed" && connector.changes.length === 0 && connector.detail.length > 0 && <span className="pk-detail">{connector.detail.join(", ")}</span>}
                    {connector.changes.length > 0 && (
                      <div className="ab-card w" aria-label={`Changed tools of ${connector.name}`} style={{ flexBasis: "100%" }}>
                        <span className="ab-k w">The server changed {connector.changes.length === 1 ? "a tool" : "these tools"}</span>
                        {connector.changes.map((change) => (
                          <div key={change.tool} className="ab-row">
                            <span className="ab-m">{change.tool}</span>
                            <span className="ab-m">{change.offered_sha256 ? `now ${shortHash(change.offered_sha256)}` : "no longer offered"}</span>
                            {change.offered_sha256 && (
                              <button type="button" className="ab-btn sm r" disabled={busy === `${connector.name}/${change.tool}`} onClick={() => void approveTool(connector, change.tool, change.offered_sha256!)}>
                                Approve this schema
                              </button>
                            )}
                          </div>
                        ))}
                        <p className="ab-m">Until you approve, the tool stays off. An approval covers exactly this schema: if the server changes it again the tool stops again. The pack&rsquo;s own pin is not edited.</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </ServersPanel>
      )}

      {catalogue && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>Agents</span>
            <span className="pk-count">{catalogue.agents.length}</span>
          </h5>
          <table className="pk-agents">
            <thead>
              <tr>
                <th scope="col">Agent</th>
                <th scope="col">For</th>
                <th scope="col">Packs</th>
                <th scope="col">Ceiling</th>
                <th scope="col">Steps</th>
              </tr>
            </thead>
            <tbody>
              {agentsFor(catalogue.agents).map((agent) => (
                <tr key={`${agent.audience}/${agent.name}`}>
                  <th scope="row">{agent.name}</th>
                  <td>{agent.audience === "admin" ? "You" : "Visitors"}</td>
                  <td>{agent.packs.join(", ")}</td>
                  <td>{agent.tier_ceiling}</td>
                  <td>{agent.steps ?? "default"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

function PackCard({
  pack,
  usage,
  busy,
  busyTool,
  onSwitch,
  onSwitchTool,
}: {
  pack: Pack;
  usage: Map<string, number>;
  busy: boolean;
  busyTool: string | null;
  onSwitch: (on: boolean) => void;
  onSwitchTool: (name: string, on: boolean, percent?: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const limits = quotaWords(pack.quota);
  const effect = effectWords(pack.tools);
  const used = pack.tools.reduce((sum, tool) => sum + (usage.get(tool.name) ?? 0), 0);
  const count = pack.on ? toolCount(pack) : "off";
  const onOff = pack.switchable && <Switch on={pack.on} label={`Give your assistant the ${pack.name} tools`} disabled={busy} onChange={onSwitch} />;
  const facts = (
    <>
      <p className="pk-why">{pack.description}</p>
      <dl className="pk-facts">
        <div>
          <dt>Tier</dt>
          <dd>{tierRange(pack.tools)}</dd>
        </div>
        {effect && (
          <div>
            <dt>Does</dt>
            <dd>{effect}</dd>
          </div>
        )}
        <div>
          <dt>Used</dt>
          <dd>{usageWords(used)}</dd>
        </div>
        {pack.needs.length > 0 && (
          <div>
            <dt>Needs</dt>
            <dd>{pack.needs.join(", ")}</dd>
          </div>
        )}
        {pack.memory_scopes.length > 0 && (
          <div>
            <dt>Memory</dt>
            <dd>{pack.memory_scopes.join(", ")}</dd>
          </div>
        )}
        {limits.map((line) => (
          <div key={line}>
            <dt>Limit</dt>
            <dd>{line}</dd>
          </div>
        ))}
        {!pack.built_in && (
          <div>
            <dt>From</dt>
            <dd>{pack.server ? "a server you connected" : "your folder of packs"}</dd>
          </div>
        )}
      </dl>
    </>
  );
  const tools = (
    <ul className="pk-tools">
      {pack.tools.map((tool) => (
        <li key={tool.name}>
          <code>{tool.name}</code>
          <span>
            {tool.tier} · {tool.effect}
            {tool.requires_owner ? " · asks you first" : ""}
            {usage.get(tool.name) ? ` · ${usage.get(tool.name)}×` : ""}
            {tool.on ? "" : " · off for everyone"}
          </span>
          {tool.on && (
            <ShareSelect percent={tool.share} label={`Share of runs that may call ${tool.name}`} disabled={busyTool === tool.name} onChange={(percent) => onSwitchTool(tool.name, true, percent)} />
          )}
          <Switch on={tool.on} label={`Allow calls to ${tool.name}`} disabled={busyTool === tool.name} onChange={(on) => onSwitchTool(tool.name, on, tool.share ?? undefined)} />
        </li>
      ))}
    </ul>
  );
  // Thirty cards of facts are a dozen screens on a phone, so there a pack is one row that opens in place.
  if (phone) {
    return (
      <Disclosure title={pack.name} note={count} end={onOff}>
        {facts}
        {pack.tools.length > 0 && tools}
      </Disclosure>
    );
  }
  return (
    <article className="pk-card" aria-label={pack.name}>
      <header className="pk-head">
        <b>{pack.name}</b>
        <span className="pk-head-r">
          <span className="k-tp" style={{ "--c": pack.on ? "var(--acc)" : "var(--dim)" } as React.CSSProperties}>
            {count}
          </span>
          {onOff}
        </span>
      </header>
      {facts}
      {pack.tools.length > 0 && (
        <button type="button" className="k-btn pk-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Hide tools" : "Show tools"}
        </button>
      )}
      {open && tools}
    </article>
  );
}
