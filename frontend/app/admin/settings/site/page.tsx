"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import ErrorsPanel from "../../../../components/admin/settings/ErrorsPanel";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState, Switch } from "../../../../components/admin/settings/controls";
import { adminBackups, adminList, failureReason, uploadImage, type BackupRun } from "../../../../lib/admin/client";
import { summariseBackups } from "../../../../lib/admin/backups";
import { IMAGE_ACCEPT, imageFileProblem } from "../../../../lib/admin/media";
import { SITE_URL } from "../../../../lib/site";
import {
  DEFAULT_SITE_PROFILE,
  changePassword,
  fetchSiteProfile,
  saveSiteProfile,
  type SiteProfile,
} from "../../../../lib/siteProfile";

const SOCIALS = [
  { key: "github", label: "GitHub", placeholder: "https://github.com/you" },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/you" },
  { key: "twitter", label: "X", placeholder: "https://x.com/you" },
] as const;

/** Settings → Profile and SEO (docs/redesign `SettingsMore`, the Site panel). */
export default function SiteSettingsPage() {
  const [saved, setSaved] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cardTitle, setCardTitle] = useState("Your latest post");

  useEffect(() => {
    void fetchSiteProfile().then((p) => {
      setSaved(p);
      setProfile(p);
    });
    void adminList()
      .then((items) => {
        const latest = items.find((item) => item.kind === "post" && item.status === "published");
        if (latest) setCardTitle(latest.title);
      })
      .catch(() => {});
  }, []);

  const dirty = JSON.stringify(profile) !== JSON.stringify(saved);
  const set = <K extends keyof SiteProfile>(key: K, value: SiteProfile[K]) =>
    setProfile((prev) => ({ ...prev, [key]: value }));

  async function save(next: SiteProfile = profile) {
    setSaving(true);
    setError(null);
    try {
      await saveSiteProfile(next);
      setSaved(next);
      setProfile(next);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  const head = <SaveState dirty={dirty} saving={saving} error={error} onSave={() => void save()} />;

  return (
    <SettingsFrame section="site">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Site</span>
          {head}
        </h5>
        <div className="k-fld">
          <label htmlFor="site-name">Name</label>
          <input
            id="site-name"
            className="k-inp"
            maxLength={64}
            value={profile.brand}
            onChange={(e) => set("brand", e.target.value)}
          />
        </div>
        <div className="k-fld">
          <label htmlFor="site-tagline">Tagline</label>
          <input
            id="site-tagline"
            className="k-inp"
            maxLength={140}
            value={profile.tagline}
            onChange={(e) => set("tagline", e.target.value)}
          />
        </div>
        <div className="k-fld">
          <label htmlFor="site-domain">Canonical domain</label>
          <div className="k-inpw">
            <span className="pre">https://</span>
            <input
              id="site-domain"
              className="k-inp mono"
              style={{ "--pl": "70px" } as CSSProperties}
              value={SITE_URL.replace(/^https?:\/\//, "")}
              readOnly
            />
          </div>
          <span className="k-help">Set at deploy time by NEXT_PUBLIC_SITE_URL, so links in feeds and emails match it.</span>
        </div>
        <div className="k-fld">
          <span className="k-fld-l">Social card</span>
          <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 12, alignItems: "center" }}>
            <div className="set-card">{cardTitle}</div>
            <span className="k-help">Generated per post from the title and topic colour.</span>
          </div>
        </div>
      </section>

      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Logo and links</span>
          {head}
        </h5>
        <div className="k-g2">
          <ImageField label="Logo" hint="The fallback share image." url={profile.logo_url} onChange={(url) => set("logo_url", url)} />
          <ImageField label="Favicon" hint="Browser tab and home-screen icon." url={profile.favicon_url} onChange={(url) => set("favicon_url", url)} />
        </div>
        {SOCIALS.map(({ key, label, placeholder }) => {
          const urlKey = `${key}_url` as const;
          const enabledKey = `${key}_enabled` as const;
          return (
            <div key={key} className="k-fld">
              <label htmlFor={`social-${key}`}>{label}</label>
              <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: 12, alignItems: "center" }}>
                <Switch on={profile[enabledKey]} label={`Show ${label} in the footer`} onChange={(on) => set(enabledKey, on)} />
                <input
                  id={`social-${key}`}
                  className="k-inp mono"
                  placeholder={placeholder}
                  value={profile[urlKey] ?? ""}
                  onChange={(e) => set(urlKey, e.target.value || null)}
                />
              </div>
            </div>
          );
        })}
        <div className="k-fld">
          <label htmlFor="discussions-repo">GitHub Discussions</label>
          <input
            id="discussions-repo"
            className="k-inp mono"
            placeholder="owner/repository"
            value={profile.discussions_repo ?? ""}
            onChange={(e) => set("discussions_repo", e.target.value.trim() || null)}
          />
          <span className="k-help">Lists its latest threads in the Library. Needs GITHUB_DISCUSSIONS_TOKEN on the server.</span>
        </div>
      </section>

      <BackupsPanel />

      <ErrorsPanel />

      <PassphrasePanel />
    </SettingsFrame>
  );
}

function ImageField({
  label,
  hint,
  url,
  onChange,
}: {
  label: string;
  hint: string;
  url: string | null;
  onChange: (url: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    const problem = imageFileProblem(file);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadImage(file));
    } catch (failure) {
      setError(failureReason(failure, "Upload failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="k-fld">
      <span className="k-fld-l">{label}</span>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        {url && (
          // eslint-disable-next-line @next/next/no-img-element -- an owner upload of any size and origin
          <img src={url} alt="" width={40} height={40} style={{ borderRadius: 8, border: "1px solid var(--line2)", objectFit: "cover" }} />
        )}
        <button className="k-btn xs" type="button" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : url ? "Replace" : "Upload"}
        </button>
        {url && (
          <button className="k-btn xs ghost" type="button" onClick={() => onChange(null)}>
            Remove
          </button>
        )}
      </div>
      <span className={`k-help${error ? " err" : ""}`}>{error ?? hint}</span>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function BackupsPanel() {
  const [runs, setRuns] = useState<BackupRun[] | null>(null);

  useEffect(() => {
    void adminBackups()
      .then(setRuns)
      .catch(() => setRuns([]));
  }, []);

  if (!runs) return null;
  const summary = summariseBackups(runs, new Date());
  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Backups</span>
      </h5>
      <div className="k-fld">
        <span className="k-fld-l">Database</span>
        <span style={{ color: summary.tone === "warn" ? "var(--bad)" : undefined }}>{summary.text}</span>
        <span className="k-help">
          Written nightly by scripts/backup.sh; scripts/restore-check.sh then restores each dump into a throwaway database.
        </span>
      </div>
    </section>
  );
}

function PassphrasePanel() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit() {
    setMessage(null);
    if (next.length < 8) return setMessage({ ok: false, text: "Use at least 8 characters." });
    if (next !== confirm) return setMessage({ ok: false, text: "The two new passphrases don't match." });
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setMessage({ ok: true, text: "✓ Passphrase changed." });
    } catch {
      setMessage({ ok: false, text: "The current passphrase is wrong." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Passphrase</span>
      </h5>
      <div className="k-g2">
        <div className="k-fld" style={{ gridColumn: "1 / -1" }}>
          <label htmlFor="pw-current">Current</label>
          <input id="pw-current" className="k-inp" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div className="k-fld">
          <label htmlFor="pw-new">New</label>
          <input id="pw-new" className="k-inp" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
        <div className="k-fld">
          <label htmlFor="pw-confirm">New, again</label>
          <input id="pw-confirm" className="k-inp" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button className="k-btn xs" type="button" disabled={busy || !current || !next || !confirm} onClick={() => void submit()}>
          {busy ? "Changing…" : "Change passphrase"}
        </button>
        {message && <span className={`k-help ${message.ok ? "ok" : "err"}`}>{message.text}</span>}
      </div>
    </section>
  );
}
