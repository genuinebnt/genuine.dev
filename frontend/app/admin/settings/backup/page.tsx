"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { Segmented, SecretField } from "../../../../components/admin/settings/controls";
import { failureReason } from "../../../../lib/admin/client";
import {
  applyBackupImport,
  getBackup,
  previewBackupImport,
  runBackupNow,
  saveBackup,
  testBackupConnection,
  type BackupConnection,
  type BackupImportReport,
  type BackupRun,
  type BackupSchedule,
  type BackupSettings,
} from "../../../../lib/admin/contentSafety";
import { relativeTime } from "../../../../lib/library";
import { DrillList, RestoreDrillPanel, useRestoreDrills } from "../../../../components/admin/settings/RestoreDrillPanel";

const GREEN = { "--c": "var(--grn)" } as CSSProperties;
const BAD = { "--c": "var(--bad)" } as CSSProperties;

const SCHEDULES: { value: BackupSchedule; label: string }[] = [
  { value: "off", label: "Only when I ask" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
];

type Connection = { state: "idle" } | { state: "testing" } | { state: "ok"; info: BackupConnection } | { state: "failed"; detail: string };

/**
 * Settings → Backup (docs/redesign `Backup`): copies every word written to a private GitHub
 * repository as Markdown, on demand or on a schedule, and restores it into any database
 * without overwriting what is there.
 */
export default function BackupSettingsPage() {
  const [settings, setSettings] = useState<BackupSettings | null>(null);
  const [repo, setRepo] = useState("");
  const [connection, setConnection] = useState<Connection>({ state: "idle" });
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<BackupImportReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const drills = useRestoreDrills();

  const adopt = useCallback((next: BackupSettings) => {
    setSettings(next);
    setRepo(next.repo);
  }, []);
  useEffect(() => void getBackup().then(adopt).catch(() => setError("couldn't load")), [adopt]);

  async function save(change: { token?: string; schedule?: BackupSchedule }) {
    if (!settings) return;
    setError(null);
    try {
      adopt(await saveBackup({ repo, token: change.token, schedule: change.schedule ?? settings.schedule }));
      setConnection({ state: "idle" });
    } catch (err) {
      setError(failureReason(err, "not saved"));
      throw err;
    }
  }

  async function test() {
    setConnection({ state: "testing" });
    try {
      setConnection({ state: "ok", info: await testBackupConnection() });
    } catch (err) {
      setConnection({ state: "failed", detail: failureReason(err, "Couldn't reach GitHub.") });
    }
  }

  async function backUpNow() {
    setRunning(true);
    setNotice(null);
    setError(null);
    try {
      const run = await runBackupNow();
      setNotice(run.ok ? (run.files_changed ? `Backed up: ${run.files_changed} files changed.` : "Nothing changed since the last backup.") : null);
      adopt(await getBackup());
    } catch (err) {
      setError(failureReason(err, "couldn't back up"));
    } finally {
      setRunning(false);
    }
  }

  async function previewImport() {
    setError(null);
    setNotice(null);
    try {
      setReport(await previewBackupImport());
    } catch (err) {
      setError(failureReason(err, "couldn't read the backup"));
    }
  }

  async function runImport() {
    setImporting(true);
    try {
      const done = await applyBackupImport();
      setReport(null);
      setNotice(
        `Imported ${done.new_documents.length} items${done.problems.length ? `; ${done.problems.length} could not be read` : ""}.`,
      );
    } catch (err) {
      setError(failureReason(err, "couldn't import"));
    } finally {
      setImporting(false);
    }
  }

  const last = settings?.runs[0];
  const dirtyRepo = settings !== null && repo.trim() !== settings.repo;
  const configured = !!settings?.repo && settings.has_token;
  const newItems = report ? report.new_documents.length + report.replaced_sample_documents.length : 0;

  return (
    <SettingsFrame
      section="backup"
      tiles={[
        {
          label: "Last backup",
          value: last ? (last.ok ? relativeTime(last.started_at, new Date()) : "Failed") : "Never",
          small: last?.ok ? `${last.files ?? 0} files` : last?.error ? "see the run list" : "",
          hot: !!last?.ok,
          color: "var(--grn)",
        },
        { label: "Schedule", value: settings ? SCHEDULES.find((s) => s.value === settings.schedule)?.label.replace("Only when I ask", "Manual") ?? "" : "", small: "03:00 UTC" },
      ]}
      aside={
        <>
          <section className="ly-pn">
            <h5 className="ly-pnh">
              <span>Last runs</span>
            </h5>
            {settings?.runs.length === 0 && <span className="k-help">No backup has run yet.</span>}
            {settings?.runs.map((run) => (
              <RunRow key={run.id} run={run} />
            ))}
          </section>
          <DrillList drills={drills.overview?.drills ?? []} />
          <section className="ly-pn">
            <h5 className="ly-pnh">
              <span>What is copied</span>
            </h5>
            <div className="ly-kv" style={{ fontSize: 12.5 }}>
              <div><span>Posts, wiki, TIL, pages</span><b>Markdown</b></div>
              <div><span>Series, topics, tags</span><b>JSON</b></div>
              <div><span>Glossary, redirects, ideas</span><b>JSON</b></div>
              <div><span>Settings that are content</span><b>JSON</b></div>
              <div><span>Images</span><b>list only</b></div>
            </div>
            <span className="k-help">Tokens and secrets are never copied. Sample content is skipped.</span>
          </section>
        </>
      }
    >
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Repository</span>
          <ConnectionPill connection={connection} />
        </h5>
        <div className="k-g2">
          <div className="k-fld" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="backup-repo">Private repository</label>
            <div className="k-inpw" style={{ "--pl": "88px", "--pr": "70px" } as CSSProperties}>
              <span className="pre">github.com/</span>
              <input
                id="backup-repo"
                className="k-inp mono"
                value={repo}
                placeholder="owner/name"
                spellCheck={false}
                onChange={(event) => setRepo(event.target.value)}
              />
              {dirtyRepo && (
                <span className="suf">
                  <button className="k-btn xs" type="button" onClick={() => void save({}).catch(() => {})}>
                    Save
                  </button>
                </span>
              )}
            </div>
            <span className="k-help">Use a private repo. Everything you write, drafts included, is copied there as Markdown.</span>
          </div>
          {settings && (
            <SecretField
              id="backup-token"
              label="Access token"
              masked={settings.has_token ? `github_pat_••••••••••••••••${settings.token_hint ?? ""}` : null}
              placeholder="github_pat_…"
              onSave={(token) => save({ token })}
              extraAction={
                <button className="k-btn xs" type="button" disabled={!configured || connection.state === "testing"} onClick={() => void test()}>
                  Test
                </button>
              }
            />
          )}
        </div>
        {connection.state === "failed" && <p className="k-help err" role="alert">{connection.detail}</p>}
        {connection.state === "ok" && !connection.info.private && (
          <p className="k-help err" role="alert">This repository is public. Backups only go to private repositories.</p>
        )}
        {connection.state === "ok" && connection.info.private && !connection.info.can_push && (
          <p className="k-help err" role="alert">The token can read this repository but not write to it.</p>
        )}
        <div className="callout callout-note">
          <div className="ctitle">token</div>
          <p>A fine-grained token for that one repository with Contents: read and write. Nothing else.</p>
        </div>
      </section>

      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Schedule</span>
          {error && <span className="k-pill c" style={BAD}>{error}</span>}
          {!error && notice && <span className="k-pill c k-st-pub">{notice}</span>}
        </h5>
        <div className="k-fld">
          <span className="k-fld-l">Back up</span>
          <Segmented
            label="Backup schedule"
            value={settings?.schedule ?? "off"}
            options={SCHEDULES}
            color="var(--grn)"
            onChange={(schedule) => void save({ schedule }).catch(() => {})}
          />
          <span className="k-help">Runs at 03:00 UTC. A run with no changes makes no commit.</span>
        </div>
        <div className="set-actions">
          <button className="k-btn go sm" type="button" disabled={!configured || running} onClick={() => void backUpNow()}>
            {running ? "Backing up…" : "Back up now"}
          </button>
          <button className="k-btn sm" type="button" disabled={!configured} onClick={() => void previewImport()}>
            Import from backup…
          </button>
        </div>
      </section>

      <RestoreDrillPanel overview={drills.overview} error={drills.error} starting={drills.starting} onStart={() => void drills.start()} />

      {report && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>Import from backup repository</span>
            <span className="set-sub">preview · nothing changed yet</span>
          </h5>
          <div>
            <div className="set-count"><span>New in this database</span><b>{report.new_documents.length}</b></div>
            <div className="set-count"><span>Already here, identical</span><b>{report.identical_documents}</b></div>
            <div className="set-count"><span>Differ · kept as they are here</span><b>{report.differing_documents.length}</b></div>
            {report.replaced_sample_documents.length > 0 && (
              <div className="set-count"><span>Replace sample content with your version</span><b>{report.replaced_sample_documents.length}</b></div>
            )}
            <div className="set-count"><span>Other new rows (series, glossary, redirects…)</span><b>{report.new_collection_rows}</b></div>
          </div>
          {report.restoring_into_empty && (
            <div className="callout callout-info">
              <div className="ctitle">empty site</div>
              <p>This database has none of your writing yet, so topics and site settings are restored from the backup too.</p>
            </div>
          )}
          <div className="callout callout-tip">
            <div className="ctitle">safe</div>
            <p>Import only adds what is missing. It never overwrites or deletes anything you have now.</p>
          </div>
          {report.problems.map((problem) => (
            <p key={problem} className="k-help err">{problem}</p>
          ))}
          <div className="set-actions">
            <button className="k-btn sm" type="button" onClick={() => setReport(null)}>
              Cancel
            </button>
            <button className="k-btn go sm" type="button" disabled={importing} onClick={() => void runImport()}>
              {importing ? "Importing…" : `Import ${newItems} items`}
            </button>
          </div>
        </section>
      )}
    </SettingsFrame>
  );
}

function ConnectionPill({ connection }: { connection: Connection }) {
  if (connection.state === "testing") return <span className="k-pill">testing…</span>;
  if (connection.state === "failed") return <span className="k-pill c" style={BAD}>not connected</span>;
  if (connection.state === "ok") {
    return connection.info.private && connection.info.can_push ? (
      <span className="k-pill c k-st-pub" style={GREEN}>connected · {connection.info.default_branch}</span>
    ) : (
      <span className="k-pill c" style={BAD}>check access</span>
    );
  }
  return null;
}

function RunRow({ run }: { run: BackupRun }) {
  const when = new Date(run.started_at).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  const detail = run.ok
    ? run.files_changed
      ? `${run.files_changed} files changed`
      : "no changes, no commit"
    : (run.error ?? "did not finish");
  return (
    <div className="set-run">
      <span className="cap">{when} · {run.trigger === "schedule" ? "scheduled" : "manual"}</span>
      {run.ok === null ? (
        <span className="k-pill">running</span>
      ) : run.ok ? (
        <span className="k-pill c k-st-pub">ok</span>
      ) : (
        <span className="k-pill c" style={BAD}>failed</span>
      )}
      <small>
        {detail}
        {run.commit_url && run.commit_sha && (
          <>
            {" · "}
            <a href={run.commit_url} target="_blank" rel="noreferrer">{run.commit_sha.slice(0, 7)}</a>
          </>
        )}
      </small>
    </div>
  );
}
