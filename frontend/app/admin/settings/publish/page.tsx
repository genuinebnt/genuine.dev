"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import TestAction, { useTestAction } from "../../../../components/admin/settings/TestAction";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { SecretField, Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import EmptyState from "../../../../components/ui/EmptyState";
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
  failureReason,
} from "../../../../lib/admin/client";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { relativeTime } from "../../../../lib/library";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import ErrorNote from "../../../../components/ui/ErrorNote";
import LoadError from "../../../../components/admin/LoadError";
import { RowsWaiting } from "@/components/ui/Skeleton";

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

const publishTestReason = (err: unknown) => failureReason(err, "Couldn't reach the repository.");

/** Settings → Publish (docs/redesign `Publish`): one public repository that mirrors the published posts. */
export default function PublishSettingsPage() {
  const [saved, setSaved] = useState<PublishSettingsView | null>(null);
  const [runs, setRuns] = useState<PublishRun[]>([]);
  const [preview, setPreview] = useState<PublishPreviewEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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
    adminPublishPreview().then(setPreview, (err) => setPreviewError(failureReason(err, "The preview needs a working connection.")));
  }, []);

  const load = useCallback(() => {
    refresh().then(
      () => setLoadError(null),
      (err) => setLoadError(failureReason(err, "Try again in a moment.")),
    );
  }, [refresh]);
  useEffect(load, [load]);
  // The history only: the repository form is rebuilt when its settings change, which would drop what is being typed.
  useSiteChanges(["publishing"], () => adminPublishHistory().then(setRuns, () => undefined));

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
          value: !saved ? "–" : !saved.repo ? "Off" : failing ? "Failing" : "Synced",
          small: lastOk ? relativeTime(lastOk.started_at, new Date()) : saved ? "not synced yet" : undefined,
          hot: Boolean(saved?.repo) && !failing,
          color: failing ? "var(--bad)" : "var(--grn)",
        },
        { label: "Files in repo", value: preview ? preview.filter((e) => e.state !== "removed").length : "–", small: preview ? `${changes} to sync` : undefined },
      ]}
      waiting={!saved && !loadError}
      aside={saved && <HistoryAside runs={runs} />}
    >
      {saved && <RepositoryPanel key={JSON.stringify(saved)} saved={saved} onChanged={refresh} />}
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>What the repo will contain</span>
          <span className="pub-note">{preview ? `${changes} changes since last sync · ${posts} post entries` : "preview"}</span>
        </h5>
        {saved && <PreviewTree entries={preview} error={previewError} configured={Boolean(saved.repo)} />}
        {!saved && loadError && <LoadError title="The publishing settings could not be loaded" reason={loadError} onRetry={load} />}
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sync, setSync] = useState<{ busy: boolean; ok: string | null; failed: string | null }>({ busy: false, ok: null, failed: null });

  const draft = { repo: repo.trim(), mode, license, auto_sync: autoSync };
  const savedDraft = { repo: saved.repo, mode: saved.mode, license: saved.license, auto_sync: saved.auto_sync };
  const dirty = countChanges(savedDraft, draft) > 0;

  async function save(token?: string) {
    setSaving(true);
    setError(null);
    try {
      await adminPutPublishSettings({ ...draft, ...(token !== undefined ? { token } : {}) });
      await onChanged();
    } catch (err) {
      setError(failureReason(err, "check the repository"));
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function syncNow() {
    setSync({ busy: true, ok: null, failed: null });
    try {
      const result = await adminSyncPublish();
      setSync({ busy: false, ok: result.committed ? `Committed ${result.files_changed} files.` : "Already up to date.", failed: null });
    } catch (err) {
      setSync({ busy: false, ok: null, failed: failureReason(err, "The sync failed.") });
    } finally {
      await onChanged();
    }
  }

  useSettingsDraft({
    changes: countChanges(savedDraft, draft),
    saving,
    error,
    onSave: () => save().catch(() => {}),
    onDiscard: () => {
      setRepo(saved.repo);
      setMode(saved.mode);
      setLicense(saved.license);
      setAutoSync(saved.auto_sync);
    },
  });
  const field = <K extends keyof typeof draft>(key: K, restore: () => void) => ({ changed: isChanged(savedDraft, draft, key), onReset: restore });

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Public repository</span>
      </h5>
      <SettingField
        id="pub-repo"
        label="Repository"
        labelFor="pub-repo-input"
        help="One repo for every article. Must be public."
        wide
        {...field("repo", () => setRepo(saved.repo))}
      >
        <div className="k-inpw" style={{ "--pl": "92px" } as CSSProperties}>
          <span className="pre">github.com/</span>
          <input {...fieldProps("code")} id="pub-repo-input" className="k-inp mono" value={repo} placeholder="owner/articles" onChange={(e) => setRepo(e.target.value)} />
        </div>
      </SettingField>
      <SecretField
        id="pub-token"
        label="Token"
        masked={saved.token_hint ? `••••••••••••••••${saved.token_hint}` : null}
        placeholder="github_pat_…"
        help="Fine-grained token for this repository only: Contents, read and write."
        onSave={(token) => save(token)}
      />
      <SettingField
        id="pub-mode"
        label="What goes in the repo"
        help="Articles are Markdown with front matter. Code blocks become real files under code/<post>/ so readers can clone and run them. Drafts, scheduled and private posts never go in."
        {...field("mode", () => setMode(saved.mode))}
      >
        <Segmented label="What goes in the repo" value={mode} options={MODES} onChange={setMode} color="var(--grn)" />
      </SettingField>
      <SettingField id="pub-license" label="License" {...field("license", () => setLicense(saved.license))}>
        <Segmented label="License" value={license} options={LICENSES} onChange={setLicense} color="var(--grn)" />
      </SettingField>
      <SettingField id="pub-auto-sync" label="Sync automatically on every publish" {...field("auto_sync", () => setAutoSync(saved.auto_sync))}>
        <Switch on={autoSync} label="Sync automatically on every publish" onChange={setAutoSync} />
      </SettingField>
      {saved.repo && <ConnectionTest />}
      <SettingField
        id="pub-sync"
        label="Sync"
        help={dirty ? "Save your changes first; a sync uses the saved settings." : "Commits what is listed below to the repository."}
        error={sync.failed}
      >
        {sync.ok && (
          <span className="set-test" role="status">
            {sync.ok}
          </span>
        )}
        <button className="set-btn p" type="button" disabled={sync.busy || dirty || !saved.repo} onClick={() => void syncNow()}>
          {sync.busy ? "Syncing…" : "Sync now"}
        </button>
      </SettingField>
    </section>
  );
}

/** The saved settings are what the server tests, so the row shows only once a repository is saved. */
function ConnectionTest() {
  const [branch, setBranch] = useState<string | null>(null);
  const run = useCallback(async () => {
    setBranch((await adminTestPublish()).default_branch);
  }, []);
  const [state, start] = useTestAction(run, publishTestReason);
  return (
    <SettingField id="pub-test" label="Connection" help={branch ? `Connected. Branch ${branch}.` : "Checks the saved repository and token."}>
      <TestAction state={state} onTest={start} label="Test connection" />
    </SettingField>
  );
}

function PreviewTree({ entries, error, configured }: { entries: PublishPreviewEntry[] | null; error: string | null; configured: boolean }) {
  if (!configured) return <EmptyState title="No repository yet" text="Set a repository above to see what would be published." />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!entries) return <RowsWaiting of="the files" count={5} height={14} />;
  if (entries.length === 0) return <EmptyState title="No published posts yet" query="posts WHERE status = 'published'" text="Posts appear here once they are published." />;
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
          <EmptyState title="Nothing synced yet" query="syncs" text="The first sync shows its time and commit here." />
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
