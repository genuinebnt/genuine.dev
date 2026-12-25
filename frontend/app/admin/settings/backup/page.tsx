"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import TestAction, { useTestAction } from "../../../../components/admin/settings/TestAction";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { SecretField } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import EmptyState from "../../../../components/ui/EmptyState";
import { Switch } from "../../../../components/ui/Switch";
import { failureReason } from "../../../../lib/admin/client";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import {
  applyBackupImport,
  downloadExport,
  getBackup,
  imageCopyOutcome,
  previewBackupImport,
  runBackupNow,
  saveBackup,
  testBackupConnection,
  type BackupImportReport,
  type BackupRun,
  type BackupSchedule,
  type BackupSettings,
} from "../../../../lib/admin/contentSafety";
import { formatBytes } from "../../../../lib/admin/media";
import { relativeTime } from "../../../../lib/library";
import { DrillList, RestoreDrillPanel, useRestoreDrills } from "../../../../components/admin/settings/RestoreDrillPanel";
import { formatDateTime } from "../../../../lib/dates";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import ErrorNote from "../../../../components/ui/ErrorNote";

const BAD = { "--c": "var(--bad)" } as CSSProperties;

/** An image copy sends about one file a second, so its count moves about this often. */
const COPY_POLL_MS = 5000;

const SCHEDULES: { value: BackupSchedule; label: string }[] = [
  { value: "off", label: "Only when I ask" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
];

/** A reachable repository the backup still cannot use; its message says what to change. */
class UnusableRepository extends Error {}

const connectionFailure = (err: unknown) => (err instanceof UnusableRepository ? err.message : failureReason(err, "Couldn't reach GitHub."));

/**
 * Settings → Backup (docs/redesign `Backup`): copies every word written to a private GitHub
 * repository as Markdown, on demand or on a schedule, and restores it into any database
 * without overwriting what is there.
 */
export default function BackupSettingsPage() {
  const [settings, setSettings] = useState<BackupSettings | null>(null);
  const [repo, setRepo] = useState("");
  const [schedule, setSchedule] = useState<BackupSchedule>("off");
  const [copyImages, setCopyImages] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [report, setReport] = useState<BackupImportReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState<"writing" | "images" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const drills = useRestoreDrills();

  const adopt = useCallback((next: BackupSettings) => {
    setSettings(next);
    setRepo(next.repo);
    setSchedule(next.schedule);
    setCopyImages(next.copy_images);
  }, []);
  useEffect(() => void getBackup().then(adopt).catch((err) => setError(failureReason(err, "The backup settings couldn't be loaded. Reload the page to try again."))), [adopt]);
  // Only what is shown: the form keeps what is being typed.
  useSiteChanges(["backups"], () => getBackup().then(setSettings, () => undefined));

  // Only the runs are taken from a poll: a half-typed repository or an unsaved choice stays as it is.
  const running = settings?.running ?? false;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      void getBackup()
        .then((next) => setSettings((now) => now && { ...now, running: next.running, runs: next.runs }))
        .catch(() => {});
    }, COPY_POLL_MS);
    return () => clearInterval(timer);
  }, [running]);

  async function save(token?: string) {
    setSaving(true);
    setSaveError(null);
    try {
      adopt(await saveBackup({ repo, token, schedule, copy_images: copyImages }));
    } catch (err) {
      setSaveError(failureReason(err, "This was not saved. Try again."));
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function download(what: "writing" | "images") {
    setDownloading(what);
    setError(null);
    try {
      await downloadExport(what === "images");
    } catch (err) {
      setError(failureReason(err, "The download could not be prepared. Try again."));
    } finally {
      setDownloading(null);
    }
  }

  async function backUpNow() {
    setStarting(true);
    setNotice(null);
    setError(null);
    try {
      const run = await runBackupNow();
      setNotice(run.ok ? (run.files_changed ? `Backed up: ${run.files_changed} files changed.` : "Nothing changed since the last backup.") : null);
      adopt(await getBackup());
    } catch (err) {
      setError(failureReason(err, "The backup did not run. Try again."));
    } finally {
      setStarting(false);
    }
  }

  async function previewImport() {
    setError(null);
    setNotice(null);
    try {
      setReport(await previewBackupImport());
    } catch (err) {
      setError(failureReason(err, "The backup could not be read. Try again."));
    }
  }

  async function runImport() {
    setImporting(true);
    try {
      const done = await applyBackupImport();
      setReport(null);
      setNotice(
        `Imported ${done.new_documents.length} items${done.problems.length ? `; ${done.problems.length} could not be read` : ""}.${done.new_images ? ` ${done.new_images} images are coming back now.` : ""}`,
      );
    } catch (err) {
      setError(failureReason(err, "Nothing was imported. Try again."));
    } finally {
      setImporting(false);
    }
  }

  const draft = { repo: repo.trim(), schedule, copyImages };
  const savedDraft = settings ? { repo: settings.repo, schedule: settings.schedule, copyImages: settings.copy_images } : draft;
  useSettingsDraft({
    changes: countChanges(savedDraft, draft),
    saving,
    error: saveError,
    onSave: () => save().catch(() => {}),
    onDiscard: () => {
      setRepo(savedDraft.repo);
      setSchedule(savedDraft.schedule);
      setCopyImages(savedDraft.copyImages);
    },
  });

  const last = settings?.runs[0];
  const sizes = settings?.sizes;
  const lastCopy = settings?.runs.find((run) => run.images_total !== null);
  const copied = lastCopy && imageCopyOutcome(lastCopy, running);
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
            {settings?.runs.length === 0 && <EmptyState title="No backup has run yet" query="backups" text="Each run, scheduled or manual, is listed here." />}
            {settings?.runs.map((run) => (
              <RunRow key={run.id} run={run} />
            ))}
          </section>
          <DrillList drills={drills.overview?.drills} />
          <section className="ly-pn">
            <h5 className="ly-pnh">
              <span>What is copied</span>
            </h5>
            <div className="ly-kv" style={{ fontSize: 12.5 }}>
              <div><span>Posts, wiki, TIL, pages</span><b>Markdown</b></div>
              <div><span>Series, topics, tags</span><b>JSON</b></div>
              <div><span>Glossary, redirects, ideas</span><b>JSON</b></div>
              <div><span>Settings that are content</span><b>JSON</b></div>
              <div><span>Images</span><b>{settings?.copy_images ? "files" : "list only"}</b></div>
            </div>
            <span className="k-help">Tokens and secrets are never copied. Sample content is skipped.</span>
          </section>
        </>
      }
    >
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Repository</span>
        </h5>
        <SettingField
          id="backup-repo"
          label="Private repository"
          labelFor="backup-repo-input"
          ownerOnly
          help="Use a private repo. Everything you write, drafts included, is copied there as Markdown."
          wide
          changed={isChanged(savedDraft, draft, "repo")}
          onReset={() => setRepo(savedDraft.repo)}
        >
          <div className="k-inpw" style={{ "--pl": "88px" } as CSSProperties}>
            <span className="pre">github.com/</span>
            <input {...fieldProps("code")}
              id="backup-repo-input"
              className="k-inp mono"
              value={repo}
              placeholder="owner/name"
              onChange={(event) => setRepo(event.target.value)}
            />
          </div>
        </SettingField>
        {settings && (
          <SecretField
            id="backup-token"
            label="Access token"
            masked={settings.has_token ? `github_pat_••••••••••••••••${settings.token_hint ?? ""}` : null}
            placeholder="github_pat_…"
            help="A fine-grained token for that one repository with Contents: read and write. Nothing else."
            onSave={(token) => save(token)}
          />
        )}
        {configured && <ConnectionTest key={`${settings?.repo}|${settings?.token_hint}`} />}
      </section>

      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Schedule</span>
          {!error && notice && <span className="k-pill c k-st-pub">{notice}</span>}
        </h5>
        {error && <ErrorNote>{error}</ErrorNote>}
        <SettingField
          id="backup-schedule"
          label="Back up"
          help="Runs at 03:00 UTC. A run with no changes makes no commit."
          changed={isChanged(savedDraft, draft, "schedule")}
          onReset={() => setSchedule(savedDraft.schedule)}
        >
          <Segmented label="Backup schedule" value={schedule} options={SCHEDULES} color="var(--grn)" onChange={setSchedule} />
        </SettingField>
        <SettingField id="backup-run" label="Manual backup" help="Copies everything to the repository now.">
          <button className="set-btn p" type="button" disabled={!configured || starting || running} onClick={() => void backUpNow()}>
            {starting ? "Backing up…" : "Back up now"}
          </button>
        </SettingField>
        <SettingField id="backup-import" label="Import" help="Previews what the repository has that this database lacks before anything is added.">
          <button className="set-btn" type="button" disabled={!configured} onClick={() => void previewImport()}>
            Import from backup…
          </button>
        </SettingField>
      </section>

      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Images</span>
        </h5>
        <SettingField
          id="backup-images"
          label="Copy images to the GitHub repository"
          help={sizes && `${sizes.images.toLocaleString("en")} images, ${formatBytes(sizes.image_bytes)}. Only new ones are sent after the first run.`}
          changed={isChanged(savedDraft, draft, "copyImages")}
          onReset={() => setCopyImages(savedDraft.copyImages)}
        >
          <Switch on={copyImages} label="Copy images to the GitHub repository" onChange={setCopyImages} />
        </SettingField>
        <SettingField
          id="backup-download"
          label="Download everything"
          help="One zip for your own disk. It needs no GitHub repository."
        >
          <div className="set-actions">
            <button className="set-btn" type="button" disabled={downloading !== null} onClick={() => void download("writing")}>
              {downloading === "writing" ? "Preparing…" : `Writing only${sizes ? `, ${formatBytes(sizes.writing_bytes)}` : ""}`}
            </button>
            <button className="set-btn" type="button" disabled={downloading !== null} onClick={() => void download("images")}>
              {downloading === "images" ? "Preparing…" : `With images${sizes ? `, ${formatBytes(sizes.writing_bytes + sizes.image_bytes)}` : ""}`}
            </button>
          </div>
        </SettingField>
        {lastCopy && copied && (
          <SettingField id="backup-last-images" label="Last image copy" help={`${relativeTime(lastCopy.started_at, new Date())}. ${copied.text}.`}>
            {copied.ok === null ? <span className="k-pill">Copying</span> : copied.ok ? <span className="k-pill c k-st-pub">OK</span> : <span className="k-pill c" style={BAD}>Failed</span>}
          </SettingField>
        )}
      </section>

      <RestoreDrillPanel overview={drills.overview} error={drills.error} starting={drills.starting} imagesCopied={settings?.copy_images ?? false} onStart={() => void drills.start()} />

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
            {report.new_images > 0 && (
              <div className="set-count"><span>Images to bring back</span><b>{report.new_images}</b></div>
            )}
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
            <ErrorNote key={problem}>{problem}</ErrorNote>
          ))}
          <div className="set-actions">
            <button className="set-btn" type="button" onClick={() => setReport(null)}>
              Cancel
            </button>
            <button className="set-btn p" type="button" disabled={importing} onClick={() => void runImport()}>
              {importing ? "Importing…" : `Import ${newItems} items`}
            </button>
          </div>
        </section>
      )}
    </SettingsFrame>
  );
}

/** The saved repository and token are what the server tests; the key restarts it from "Not tested" after a save. */
function ConnectionTest() {
  const [branch, setBranch] = useState<string | null>(null);
  const run = useCallback(async () => {
    const info = await testBackupConnection();
    if (!info.private) throw new UnusableRepository("This repository is public. Backups only go to private repositories.");
    if (!info.can_push) throw new UnusableRepository("The token can read this repository but not write to it.");
    setBranch(info.default_branch);
  }, []);
  const [state, start] = useTestAction(run, connectionFailure);
  return (
    <SettingField id="backup-test" label="Connection" help={branch ? `Connected. Branch ${branch}.` : "Checks that the saved token can write to the saved private repository."}>
      <TestAction state={state} onTest={start} label="Test connection" />
    </SettingField>
  );
}

function RunRow({ run }: { run: BackupRun }) {
  const when = formatDateTime(run.started_at, { local: true });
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
