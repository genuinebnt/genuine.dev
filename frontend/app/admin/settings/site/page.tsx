"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useLoadError } from "../../../../hooks/useLoadError";
import LoadError from "../../../../components/admin/LoadError";
import EditWithAi from "../../../../components/admin/editAi/EditWithAi";
import ErrorsPanel from "../../../../components/admin/settings/ErrorsPanel";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { SecretField, Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import {
  adminBackups,
  adminDiscussionsTokenHint,
  adminList,
  adminPutDiscussionsToken,
  failureReason,
  uploadImage,
  type BackupRun,
} from "../../../../lib/admin/client";
import { summariseBackups } from "../../../../lib/admin/backups";
import { IMAGE_ACCEPT, imageFileProblem } from "../../../../lib/admin/media";
import { SITE_URL } from "../../../../lib/site";
import {
  DEFAULT_SITE_PROFILE,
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

  useSettingsDraft({
    changes: countChanges(saved, profile),
    saving,
    error,
    onSave: () => save(),
    onDiscard: () => setProfile(saved),
  });
  const field = <K extends keyof SiteProfile>(key: K) => ({
    changed: isChanged(saved, profile, key),
    onReset: () => set(key, saved[key]),
  });

  return (
    <SettingsFrame section="site">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Site</span>
        </h5>
        <SettingField id="site-name" label="Name" labelFor="site-name-input" wide {...field("brand")}>
          <input {...fieldProps("text")} id="site-name-input" className="k-inp" maxLength={64} value={profile.brand} onChange={(e) => set("brand", e.target.value)} />
        </SettingField>
        <SettingField id="site-tagline" label="Tagline" labelFor="site-tagline-input" wide {...field("tagline")}>
          <input {...fieldProps("text")} id="site-tagline-input" className="k-inp" maxLength={140} value={profile.tagline} onChange={(e) => set("tagline", e.target.value)} />
        </SettingField>
        <EditWithAi kind="site_text" values={{ tagline: profile.tagline }} onChange={(changes) => changes.tagline !== undefined && set("tagline", changes.tagline)} />
        <SettingField
          id="site-domain"
          label="Canonical domain"
          labelFor="site-domain-input"
          help="Set at deploy time by NEXT_PUBLIC_SITE_URL, so links in feeds and emails match it."
          wide
        >
          <div className="k-inpw">
            <span className="pre">https://</span>
            <input {...fieldProps("url")} id="site-domain-input" className="k-inp mono" style={{ "--pl": "70px" } as CSSProperties} value={SITE_URL.replace(/^https?:\/\//, "")} readOnly />
          </div>
        </SettingField>
        <SettingField id="site-card" label="Social card" help="Generated per post from the title and topic colour." wide>
          <div className="set-card">{cardTitle}</div>
        </SettingField>
      </section>

      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Logo and links</span>
        </h5>
        <ImageField id="logo" label="Logo" hint="The fallback share image." url={profile.logo_url} onChange={(url) => set("logo_url", url)} {...field("logo_url")} />
        <ImageField id="favicon" label="Favicon" hint="Browser tab and home-screen icon." url={profile.favicon_url} onChange={(url) => set("favicon_url", url)} {...field("favicon_url")} />
        {SOCIALS.map(({ key, label, placeholder }) => {
          const urlKey = `${key}_url` as const;
          const enabledKey = `${key}_enabled` as const;
          return (
            <SettingField
              key={key}
              id={`social-${key}`}
              label={label}
              labelFor={`social-${key}-input`}
              changed={isChanged(saved, profile, urlKey) || isChanged(saved, profile, enabledKey)}
              onReset={() => setProfile((prev) => ({ ...prev, [urlKey]: saved[urlKey], [enabledKey]: saved[enabledKey] }))}
              wide
            >
              <Switch on={profile[enabledKey]} label={`Show ${label} in the footer`} onChange={(on) => set(enabledKey, on)} />
              <input {...fieldProps("url")}
                id={`social-${key}-input`}
                className="k-inp mono"
                placeholder={placeholder}
                value={profile[urlKey] ?? ""}
                onChange={(e) => set(urlKey, e.target.value || null)}
              />
            </SettingField>
          );
        })}
        <SettingField
          id="discussions-repo"
          label="GitHub Discussions"
          labelFor="discussions-repo-input"
          help="Lists its latest threads in the Library."
          wide
          {...field("discussions_repo")}
        >
          <input {...fieldProps("code")}
            id="discussions-repo-input"
            className="k-inp mono"
            placeholder="owner/repository"
            value={profile.discussions_repo ?? ""}
            onChange={(e) => set("discussions_repo", e.target.value.trim() || null)}
          />
        </SettingField>
        <DiscussionsToken />
      </section>

      <BackupsPanel />

      <ErrorsPanel />

    </SettingsFrame>
  );
}

/** Saves on its own, so the token is sent once and stays out of the profile, which is public. */
function DiscussionsToken() {
  const [hint, setHint] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    void adminDiscussionsTokenHint().then(setHint, () => {});
  }, []);

  if (hint === undefined) return null;
  return (
    <SecretField
      id="discussions-token"
      label="Discussions token"
      masked={hint ? `••••••••••••••••${hint}` : null}
      placeholder="github_pat_…"
      help="A fine-grained token for that repository only, with Discussions: read-only."
      onSave={async (token) => {
        await adminPutDiscussionsToken(token);
        setHint(await adminDiscussionsTokenHint());
      }}
    />
  );
}

function ImageField({
  id,
  label,
  hint,
  url,
  onChange,
  changed,
  onReset,
}: {
  id: string;
  label: string;
  hint: string;
  url: string | null;
  onChange: (url: string | null) => void;
  changed: boolean;
  onReset: () => void;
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
    <SettingField id={id} label={label} help={hint} error={error} changed={changed} onReset={onReset}>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- an owner upload of any size and origin
        <img src={url} alt="" width={30} height={30} style={{ borderRadius: 8, border: "1px solid var(--line2)", objectFit: "cover" }} />
      )}
      <button className="set-btn" type="button" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Uploading…" : url ? "Replace" : "Upload"}
      </button>
      {url && (
        <button className="set-btn" type="button" onClick={() => onChange(null)}>
          Remove
        </button>
      )}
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
    </SettingField>
  );
}

function BackupsPanel() {
  const [runs, setRuns] = useState<BackupRun[] | null>(null);

  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(() => {
    adminBackups().then(
      (found) => {
        loaded();
        setRuns(found);
      },
      failed,
    );
  }, [failed, loaded]);
  useEffect(load, [load]);

  if (!runs && loadError) {
    return (
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Backups</span>
        </h5>
        <LoadError title="The backup record could not be loaded" reason={loadError} onRetry={load} />
      </section>
    );
  }
  if (!runs) return null;
  const summary = summariseBackups(runs, new Date());
  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Backups</span>
      </h5>
      <SettingField
        id="db-backup"
        label="Database"
        help="Written nightly by scripts/backup.sh; scripts/restore-check.sh then restores each dump into a throwaway database."
      >
        <span style={{ font: "500 12px var(--sans)", color: summary.tone === "warn" ? "var(--bad)" : undefined }}>{summary.text}</span>
      </SettingField>
    </section>
  );
}
