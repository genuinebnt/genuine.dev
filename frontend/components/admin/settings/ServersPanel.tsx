"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import Segmented from "@/components/ui/Segmented";
import { useSiteChanges } from "@/hooks/useSiteChanges";
import { fieldProps } from "@/lib/fieldKinds";
import { failureWords } from "@/lib/failureWords";
import { adminSwitchPack } from "@/lib/admin/packs";
import {
  STATE_WORDS,
  adminLookAtServer,
  adminRemoveServer,
  adminSaveServer,
  adminServers,
  goneTools,
  picksOf,
  serverLine,
  startingUses,
  type Offer,
  type ServerState,
  type ToolServer,
  type Use,
} from "@/lib/admin/servers";
import { plural } from "@/lib/plural";
import SettingField from "./SettingField";
import { Switch } from "./controls";
import ErrorNote from "../../ui/ErrorNote";

const STATE_COLOUR: Record<ServerState, string> = {
  suggested: "var(--vio)",
  off: "var(--dim)",
  ready: "var(--grn)",
  not_tried: "var(--dim)",
  unavailable: "var(--bad)",
  changed: "var(--warn)",
};

const USES: { value: Use; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "ask", label: "Ask me" },
  { value: "use", label: "Use" },
];

/**
 * Settings → Packs and agents, "Outside servers" (docs/redesign Agent board, "Other servers · MCP"): tool servers the owner
 * connects. A server gives the assistant only the tools chosen here. `children` lists the servers that packs from the owner's
 * folder reach, which are set up there and only shown.
 */
export default function ServersPanel({ fromPacks, onChange, children }: { fromPacks: number; onChange: () => void; children?: ReactNode }) {
  const [servers, setServers] = useState<ToolServer[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const confirm = useConfirm();

  const load = useCallback(() => adminServers().then(setServers, () => setError("Couldn't load the servers.")), []);
  useEffect(() => {
    void load();
  }, [load]);
  useSiteChanges(["servers"], load);

  async function act(server: ToolServer, work: () => Promise<void>, otherwise: string) {
    setBusy(server.id);
    setError(null);
    try {
      await work();
      await load();
      onChange();
    } catch (failure) {
      setError(failureWords(failure, otherwise));
    } finally {
      setBusy(null);
    }
  }

  async function remove(server: ToolServer) {
    const loses = server.suggested ? "The suggestion is taken off this list." : `Your assistant loses its ${plural(server.tools.length, "tool")}${server.token_hint ? ", and the saved token is deleted" : ""}.`;
    if (!(await confirm({ title: `Remove ${server.title}?`, body: loses, confirmLabel: "Remove" }))) return;
    await act(server, () => adminRemoveServer(server.id), "The server couldn't be removed.");
  }

  function saved() {
    setOpen(null);
    void load();
    onChange();
  }

  return (
    <section className="ly-pn set-pn" aria-label="Outside servers">
      <h5 className="ly-pnh">
        <span>Outside servers</span>
        <span className="pk-count">{(servers?.length ?? 0) + fromPacks}</span>
      </h5>
      <p className="pk-why">
        Give your assistant tools from another server (MCP). It gets only the ones you choose. What they answer is treated as text from outside, so after reading it the assistant asks you before it calls an
        outside server again.
      </p>
      {error && (
        <ErrorNote>
          {error}
        </ErrorNote>
      )}
      <ul className="pk-list">
        {servers?.map((server) => (
          <li key={server.id} className="pk-row">
            <span className="pk-name">{server.title}</span>
            <span className="pk-meta">{serverLine(server)}</span>
            <span className="k-tp" style={{ "--c": STATE_COLOUR[server.state] } as CSSProperties}>
              {STATE_WORDS[server.state]}
            </span>
            <span className="sv-acts">
              {!server.suggested && (
                <Switch
                  on={server.state !== "off"}
                  label={`Give your assistant the tools of ${server.title}`}
                  disabled={busy === server.id}
                  onChange={(on) => void act(server, () => adminSwitchPack(server.name, on), "The switch was not saved.")}
                />
              )}
              <button type="button" className="set-btn" aria-expanded={open === server.id} onClick={() => setOpen(open === server.id ? null : server.id)}>
                {server.suggested ? "Choose its tools" : "Change"}
              </button>
              <button type="button" className="set-btn" disabled={busy === server.id} onClick={() => void remove(server)}>
                Remove
              </button>
            </span>
            {server.note && <span className="pk-detail sv-line">{server.note}</span>}
            {server.state === "unavailable" && <span className="pk-detail sv-line">It could not be used last time: {server.detail.join("; ")}.</span>}
            {server.state === "changed" && <span className="pk-detail sv-line">The server changed {server.detail.join(", ")}. It stays off until you press Change, read it and save.</span>}
            {open === server.id && <ServerForm server={server} onSaved={saved} onCancel={() => setOpen(null)} />}
          </li>
        ))}
      </ul>
      {open === "new" ? (
        <ServerForm onSaved={saved} onCancel={() => setOpen(null)} />
      ) : (
        <div className="pk-add-actions">
          <button type="button" className="k-btn" onClick={() => setOpen("new")}>
            Add a server
          </button>
        </div>
      )}
      {children}
    </section>
  );
}

/** A server's address, token and tools. A saved one is asked what it offers as soon as this opens. */
function ServerForm({ server, onSaved, onCancel }: { server?: ToolServer; onSaved: () => void; onCancel: () => void }) {
  const [url, setUrl] = useState(server?.url ?? "");
  const [title, setTitle] = useState(server?.title ?? "");
  const [note, setNote] = useState(server?.note ?? "");
  const [token, setToken] = useState("");
  const [keepsToken, setKeepsToken] = useState(Boolean(server?.token_hint));
  const [offer, setOffer] = useState<Offer | null>(null);
  const [uses, setUses] = useState<Record<string, Use>>({});
  const [busy, setBusy] = useState<"look" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = server?.tools ?? [];
  const id = server?.id ?? "new";
  const typed = keepsToken ? undefined : token.trim();
  const picks = offer ? picksOf(offer, uses) : [];
  const gone = offer ? goneTools(offer, saved) : [];

  async function look() {
    setBusy("look");
    setError(null);
    try {
      const found = await adminLookAtServer({ url: url.trim(), token: typed, id: server?.id });
      setOffer(found);
      setUses(startingUses(found, saved));
      setTitle((now) => now || (found.server ?? "").slice(0, 60));
    } catch (failure) {
      setOffer(null);
      setError(failureWords(failure, "The server did not show its tools."));
    } finally {
      setBusy(null);
    }
  }

  const first = useRef(server ? look : null);
  useEffect(() => {
    void first.current?.();
    first.current = null;
  }, []);

  /** Another address or token may be offered other tools, so the list is asked for again. */
  function elsewhere(change: () => void) {
    change();
    setOffer(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!offer) return look();
    setBusy("save");
    setError(null);
    try {
      await adminSaveServer(server?.id ?? null, { title: title.trim(), url: url.trim(), note: note.trim(), token: typed, tools: picks });
      onSaved();
    } catch (failure) {
      setError(failureWords(failure, "The server was not saved."));
      setBusy(null);
    }
  }

  const readers = offer?.tools.filter((tool) => tool.reads_only && !tool.unusable) ?? [];
  return (
    <form className="pk-add sv-form" aria-label={server ? server.title : "Add a server"} onSubmit={(event) => void submit(event)}>
      <SettingField id={`server-${id}-url`} label="Address" labelFor={`server-${id}-url-input`} wide>
        <input id={`server-${id}-url-input`} {...fieldProps("url")} className="k-inp mono" placeholder="https://example.com/mcp" required value={url} onChange={(event) => elsewhere(() => setUrl(event.target.value))} />
      </SettingField>
      <SettingField id={`server-${id}-token`} label="Token" labelFor={keepsToken ? undefined : `server-${id}-token-input`} help="Only if the server asks for one. It is kept sealed on your site and sent to this address only." wide>
        {keepsToken ? (
          <>
            <code>…{server?.token_hint}</code>
            <button type="button" className="set-btn" onClick={() => elsewhere(() => setKeepsToken(false))}>
              Replace or remove
            </button>
          </>
        ) : (
          <input id={`server-${id}-token-input`} {...fieldProps("password", { autoComplete: "off" })} className="k-inp mono" type="password" value={token} onChange={(event) => elsewhere(() => setToken(event.target.value))} />
        )}
      </SettingField>
      {offer && (
        <>
          <SettingField id={`server-${id}-title`} label="Name" labelFor={`server-${id}-title-input`} wide>
            <input id={`server-${id}-title-input`} {...fieldProps("text")} className="k-inp" maxLength={60} required value={title} onChange={(event) => setTitle(event.target.value)} />
          </SettingField>
          <SettingField id={`server-${id}-note`} label="What it is for" labelFor={`server-${id}-note-input`} help="Your assistant reads this to know when to use it." wide>
            <input id={`server-${id}-note-input`} {...fieldProps("text")} className="k-inp" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
          </SettingField>
          <div className="sv-head">
            <b>Its tools</b>
            <span className="pk-meta">Described in the server&rsquo;s own words, which your assistant reads too.</span>
            {readers.length > 1 && (
              <button type="button" className="set-btn" onClick={() => setUses((now) => ({ ...now, ...Object.fromEntries(readers.map((tool) => [tool.name, "use" as const])) }))}>
                Use the {readers.length} that only read
              </button>
            )}
          </div>
          {gone.length > 0 && <p className="pk-meta">No longer offered: {gone.join(", ")}.</p>}
          {offer.tools.length === 0 && <p className="pk-meta">This server offers no tools.</p>}
          <ul className="sv-tools">
            {offer.tools.map((tool) => (
              <li key={tool.name}>
                <span>
                  <code>{tool.name}</code>
                  <span className="pk-meta">{tool.reads_only ? "only reads" : "may change things"}</span>
                </span>
                <p>{tool.unusable ?? tool.description}</p>
                {!tool.unusable && <Segmented label={`Use ${tool.name}`} value={uses[tool.name] ?? "off"} options={USES} onChange={(use) => setUses((now) => ({ ...now, [tool.name]: use }))} color="var(--vio)" />}
              </li>
            ))}
          </ul>
        </>
      )}
      {error && (
        <ErrorNote>
          {error}
        </ErrorNote>
      )}
      <div className="pk-add-actions">
        {offer ? (
          <button type="submit" className="k-btn go" disabled={busy !== null || picks.length === 0 || !title.trim()}>
            {busy === "save" ? "Saving…" : picks.length === 0 ? "Choose a tool" : `Save with ${plural(picks.length, "tool")}`}
          </button>
        ) : (
          <button type="submit" className="k-btn go" disabled={busy !== null || !url.trim()}>
            {busy === "look" ? "Asking the server…" : "Show its tools"}
          </button>
        )}
        <button type="button" className="k-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
