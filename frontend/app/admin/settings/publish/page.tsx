"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState, SecretField, Segmented, Switch } from "../../../../components/admin/settings/controls";
import {
  adminGetPublishSettings,
  adminPublishHistory,
  adminPublishPreview,
  adminPutPublishSettings,
  adminSyncPublish,
  adminTestPublish,
  type PublishLicense,
  type PublishMode,
  type PublishPreviewEntry,
  type PublishRun,
  type PublishSettingsView,
} from "../../../../lib/admin/client";
import { relativeTime } from "../../../../lib/library";

const MODES: { value: PublishMode; label: string }[] = [
  { value: "articles-and-code", label: "Articles and code" },
  { value: "code-only", label: "Code only" },
  { value: "articles-only", label: "Articles only" },
];

const LICENSES: { value: PublishLicense; label: string }[] = [
  { value: "mit", label: "MIT" },
  { value: "cc-by", label: "CC BY 4.0" },
  { value: "none", label: "None" },
];

const GREEN = { "--c": "var(--grn)" } as CSSProperties;

/** What went wrong, from an API error whose message carries the server's explanation. */
function reason(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : "";
  return /: (.+)$/s.exec(message)?.[1]?.replace(/^\{"error":"(.*)"\}$/, "$1") ?? fallback;
}

/** Settings → Publish (docs/redesign `Publish`): one public repository that mirrors the published posts. */
export default function PublishSettingsPage() {
  const [saved, setSaved] = useState<PublishSettingsView | null>(null);
  const [runs, setRuns] = useState<PublishRun[]>([]);
  const [preview, setPreview] = useState<PublishPreviewEntry[] | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [settings, history] = await Promise.all([adminGetPublishSettings(), adminPublishHistory().catch(() => [])]);
    setSaved(settings);
    setRuns(history);
    if (!settings.repo) {
      setPreview(null);
      return;
    }
    setPreviewError(null);
    adminPublishPreview().then(setPreview, (err) => setPreviewError(reason(err, "The preview needs a working connection.")));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const lastOk = runs.find((run) => run.ok && run.commit_sha);
  const lastRun = runs[0];
  const failing = lastRun !== undefined && !lastRun.ok;
  const changes = preview?.filter((entry) => entry.state !== "same").length ?? 0;
  const posts = preview?.filter((entry) => entry.path.startsWith("posts/") || entry.path.endsWith("/README.md")).length ?? 0;

  return (
    <SettingsFrame
      section="publish"
      tiles={[
        {
          label: "Publish",
          value: !saved?.repo ? "Off" : failing ? "Failing" : "Synced",
          small: lastOk ? relativeTime(lastOk.started_at, new Date()) : "not synced yet",
          hot: Boolean(saved?.repo) && !failing,
          color: failing ? "var(--bad)" : "var(--grn)",
        },
        { label: "Files in repo", value: preview ? preview.filter((e) => e.state !== "removed").length : "–", small: `${changes} to sync` },
      ]}
      aside={<HistoryAside runs={runs} />}
    >
      {saved && <RepositoryPanel key={JSON.stringify(saved)} saved={saved} onChanged={refresh} />}
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>What the repo will contain</span>
          <span className="pub-note">{preview ? `${changes} changes since last sync · ${posts} post entries` : "preview"}</span>
        </h5>
        <PreviewTree entries={preview} error={previewError} configured={Boolean(saved?.repo)} />
        <span className="k-help">
          Anything else in the repository is left alone. Pull requests are suggestions you review here; nothing is imported on its own.
        </span>
      </section>
    </SettingsFrame>
  );
}

function RepositoryPanel({ saved, onChanged }: { saved: PublishSettingsView; onChanged: () => Promise<void> }) {
  const [repo, setRepo] = useState(saved.repo);
  const [mode, setMode] = useState(saved.mode);
  const [license, setLicense] = useState(saved.license);
  const [autoSync, setAutoSync] = useState(saved.auto_sync);
  const [discussions, setDiscussions] = useState(saved.discussions);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"test" | "sync" | null>(null);

  const dirty =
    repo.trim() !== saved.repo ||
    mode !== saved.mode ||
    license !== saved.license ||
    autoSync !== saved.auto_sync ||
    discussions !== saved.discussions;

  async function save(token?: string) {
    setSaving(true);
    setError(null);
    try {
      await adminPutPublishSettings({
        repo: repo.trim(),
        mode,
        license,
        auto_sync: autoSync,
        discussions,
        ...(token !== undefined ? { token } : {}),
      });
      await onChanged();
    } catch (err) {
      setError(reason(err, "check the repository"));
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setBusy("test");
    setNotice(null);
    try {
      const { default_branch } = await adminTestPublish();
      setNotice(`Connected. Branch ${default_branch}.`);
    } catch (err) {
      setNotice(reason(err, "Couldn't reach the repository."));
    } finally {
      setBusy(null);
    }
  }

  async function syncNow() {
    setBusy("sync");
    setNotice(null);
    try {
      const result = await adminSyncPublish();
      setNotice(result.committed ? `Committed ${result.files_changed} files.` : "Already up to date.");
    } catch (err) {
      setNotice(reason(err, "The sync failed."));
    } finally {
      setBusy(null);
      await onChanged();
    }
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Public repository</span>
        {dirty || saving || error ? (
          <SaveState dirty={dirty} saving={saving} error={error} onSave={() => void save().catch(() => {})} />
        ) : saved.token_hint ? (
          <span className="k-pill c k-st-pub">connected</span>
        ) : (
          <span className="k-pill c k-st-draft">no token</span>
        )}
      </h5>
      <div className="k-g2">
        <div className="k-fld">
          <label htmlFor="pub-repo">Repository</label>
          <div className="k-inpw" style={{ "--pl": "92px" } as CSSProperties}>
            <span className="pre">github.com/</span>
            <input id="pub-repo" className="k-inp mono" value={repo} placeholder="owner/articles" onChange={(e) => setRepo(e.target.value)} />
          </div>
          <span className="k-help">One repo for every article. Must be public.</span>
        </div>
        <SecretField
          id="pub-token"
          label="Token"
          masked={saved.token_hint ? `••••••••••••••••${saved.token_hint}` : null}
          placeholder="github_pat_…"
          onSave={(token) => save(token)}
        />
        <div className="k-fld" style={{ gridColumn: "1 / -1" }}>
          <span className="k-fld-l">What goes in the repo</span>
          <Segmented label="What goes in the repo" value={mode} options={MODES} onChange={setMode} color="var(--grn)" />
          <span className="k-help">
            Articles are Markdown with front matter. Code blocks become real files under code/&lt;post&gt;/ so readers can clone and
            run them. Drafts, scheduled and private posts never go in.
          </span>
        </div>
        <div className="k-fld">
          <span className="k-fld-l">License</span>
          <Segmented label="License" value={license} options={LICENSES} onChange={setLicense} color="var(--grn)" />
        </div>
        <div className="k-fld">
          <span className="k-fld-l">Automation</span>
          <Switch on={discussions} onChange={setDiscussions}>
            One GitHub Discussion per post
          </Switch>
          <Switch on={autoSync} onChange={setAutoSync}>
            Sync automatically on every publish
          </Switch>
        </div>
      </div>
      <span className="k-help">
        Fine-grained token for this repository only: Contents and Discussions, read and write.
      </span>
      <div className="pub-actions">
        <button className="k-btn xs" type="button" disabled={busy !== null || dirty || !saved.repo} onClick={() => void test()}>
          Test connection
        </button>
        <button className="k-btn xs pri" type="button" style={GREEN} disabled={busy !== null || dirty || !saved.repo} onClick={() => void syncNow()}>
          {busy === "sync" ? "Syncing…" : "Sync now"}
        </button>
        {notice && <span className="k-help" role="status">{notice}</span>}
      </div>
    </section>
  );
}

function PreviewTree({ entries, error, configured }: { entries: PublishPreviewEntry[] | null; error: string | null; configured: boolean }) {
  if (!configured) return <p className="k-help">Set a repository to see what would be published.</p>;
  if (error) return <p className="k-help err">{error}</p>;
  if (!entries) return <p className="k-help">Loading…</p>;
  if (entries.length === 0) return <p className="k-help">No published posts yet.</p>;
  return (
    <div className="pub-tree" role="list" aria-label="Files in the repository">
      {entries.map((entry) => (
        <div key={entry.path} role="listitem" className={entry.state}>
          <span>{entry.path}</span>
          {entry.state !== "same" && <em>{entry.state === "new" ? "+ new" : entry.state === "edited" ? "~ edited" : "removed"}</em>}
        </div>
      ))}
    </div>
  );
}

function HistoryAside({ runs }: { runs: PublishRun[] }) {
  const last = runs[0];
  return (
    <>
      <section className="ly-pn">
        <h5 className="ly-pnh">
          <span>Last sync</span>
          {last && <span className={`k-pill c ${last.ok ? "k-st-pub" : ""}`} style={last.ok ? undefined : ({ "--c": "var(--bad)" } as CSSProperties)}>{last.ok ? "ok" : "failed"}</span>}
        </h5>
        {last ? (
          <div className="ly-kv" style={{ fontSize: "12.5px" }}>
            <div>
              <span>When</span>
              <b>{relativeTime(last.started_at, new Date())}</b>
            </div>
            {last.commit_sha && (
              <div>
                <span>Commit</span>
                <b className="mono">
                  <a href={last.commit_url ?? undefined} target="_blank" rel="noopener noreferrer">
                    {last.commit_sha.slice(0, 7)}
                  </a>
                </b>
              </div>
            )}
            {last.error && (
              <div>
                <span>Error</span>
                <b>{last.error}</b>
              </div>
            )}
          </div>
        ) : (
          <p className="k-help">Nothing synced yet.</p>
        )}
      </section>
      <section className="ly-pn">
        <h5 className="ly-pnh">
          <span>History</span>
        </h5>
        <div className="pub-runs">
          {runs.map((run) => (
            <div key={run.id}>
              <span>{relativeTime(run.started_at, new Date())}</span>
              <span className={run.ok ? "" : "bad"}>{run.ok ? `${run.files_changed} files · ${run.trigger}` : (run.error ?? "failed")}</span>
              {run.commit_url ? (
                <a href={run.commit_url} target="_blank" rel="noopener noreferrer">
                  {run.commit_sha?.slice(0, 7)}
                </a>
              ) : (
                <span>{run.ok ? "" : "failed"}</span>
              )}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
