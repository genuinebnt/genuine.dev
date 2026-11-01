"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import { uploadImage } from "../../../../lib/admin/client";
import {
  DEFAULT_SITE_PROFILE,
  changePassword,
  fetchSiteProfile,
  saveSiteProfile,
  type SiteProfile,
} from "../../../../lib/siteProfile";

const SOCIALS: { key: "github" | "linkedin" | "twitter"; label: string; placeholder: string }[] = [
  { key: "github", label: "GitHub", placeholder: "https://github.com/you" },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/you" },
  { key: "twitter", label: "Twitter / X", placeholder: "https://x.com/you" },
];

export default function SiteSettingsPage() {
  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"logo" | "favicon" | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const faviconInput = useRef<HTMLInputElement>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaved, setPwSaved] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    void fetchSiteProfile().then(setProfile);
  }, []);

  function set<K extends keyof SiteProfile>(key: K, value: SiteProfile[K]) {
    setProfile((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function pickLogoOrFavicon(kind: "logo" | "favicon", file: File) {
    setUploading(kind);
    try {
      const url = await uploadImage(file);
      set(kind === "logo" ? "logo_url" : "favicon_url", url);
    } catch (err) {
      setSaveError(String(err));
    } finally {
      setUploading(null);
    }
  }

  async function save() {
    setSaveError(null);
    try {
      await saveSiteProfile(profile);
    } catch (err) {
      setSaveError(String(err));
      return;
    }
    window.dispatchEvent(new Event("theme-updated"));
    setSaved(true);
  }

  async function submitPasswordChange() {
    setPwError(null);
    setPwSaved(false);
    if (newPw.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPw !== pwConfirm) {
      setPwError("New password and confirmation don't match.");
      return;
    }
    setPwBusy(true);
    try {
      await changePassword(currentPw, newPw);
      setCurrentPw("");
      setNewPw("");
      setPwConfirm("");
      setPwSaved(true);
    } catch {
      setPwError("Current password is incorrect.");
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <AdminSettingsShell active="site">
      <div className="ts-page-title">Site</div>
      <div className="ts-page-sub">
        Brand identity, logo/favicon, social links, the comments feature flag, and your admin
        password.
      </div>

      <div className="ts-sec-h">brand</div>
      <div className="settings-inline-form">
        <div className="settings-field">
          <label htmlFor="brand-name">Site name</label>
          <input
            id="brand-name"
            className="mf-input"
            value={profile.brand}
            onChange={(e) => set("brand", e.target.value)}
            placeholder="genuine.dev"
            maxLength={64}
          />
          <span className="ts-toggle-sub">
            Shown in the nav, the hero typewriter animation, and page titles/social previews.
          </span>
        </div>
        <div className="settings-field">
          <label htmlFor="tagline">Tagline</label>
          <input
            id="tagline"
            className="mf-input"
            value={profile.tagline}
            onChange={(e) => set("tagline", e.target.value)}
            placeholder="I build systems and write about how they break."
            maxLength={140}
          />
          <span className="ts-toggle-sub">The footer headline; its last word is lit.</span>
        </div>
      </div>

      <div className="ts-sec-h">logo &amp; favicon</div>
      <div className="ts-logo-row">
        <LogoPicker
          label="Logo"
          hint="Used for social preview cards (Open Graph)."
          url={profile.logo_url}
          busy={uploading === "logo"}
          inputRef={logoInput}
          onPick={(f) => void pickLogoOrFavicon("logo", f)}
          onClear={() => set("logo_url", null)}
        />
        <LogoPicker
          label="Favicon"
          hint="Browser tab icon and apple-touch-icon."
          url={profile.favicon_url}
          busy={uploading === "favicon"}
          inputRef={faviconInput}
          onPick={(f) => void pickLogoOrFavicon("favicon", f)}
          onClear={() => set("favicon_url", null)}
        />
      </div>

      <div className="ts-sec-h">about-me links</div>
      <div className="ts-font-toggles">
        {SOCIALS.map(({ key, label, placeholder }) => {
          const urlKey = `${key}_url` as const;
          const enabledKey = `${key}_enabled` as const;
          return (
            <div key={key} className="ts-social-row">
              <div
                className="ts-toggle-switch-standalone"
                role="switch"
                aria-checked={profile[enabledKey]}
                aria-label={`Show ${label} link`}
                onClick={() => set(enabledKey, !profile[enabledKey] as SiteProfile[typeof enabledKey])}
              >
                <span className={`ts-toggle-switch${profile[enabledKey] ? " ts-on" : ""}`}>
                  <span className="ts-toggle-knob" />
                </span>
              </div>
              <span className="ts-social-label">{label}</span>
              <input
                className="mf-input"
                value={profile[urlKey] ?? ""}
                onChange={(e) => set(urlKey, (e.target.value || null) as SiteProfile[typeof urlKey])}
                placeholder={placeholder}
              />
            </div>
          );
        })}
      </div>

      <div className="ts-sec-h">comments</div>
      <div className="ts-toggle-row" onClick={() => set("comments_enabled", !profile.comments_enabled)}>
        <span className={`ts-toggle-switch${profile.comments_enabled ? " ts-on" : ""}`} role="switch" aria-checked={profile.comments_enabled}>
          <span className="ts-toggle-knob" />
        </span>
        <span className="ts-toggle-label">
          Comments enabled
          <span className="ts-toggle-sub">
            Off hides the comment form/list on posts and rejects new submissions server-side.
          </span>
        </span>
      </div>

      <div className="ts-save-bar">
        <span className="ts-save-bar-txt">
          {saved ? "Site settings saved." : "Unsaved changes."}
        </span>
        {saveError && <span className="ts-toggle-sub" style={{ color: "var(--warn)" }}>{saveError}</span>}
        <button type="button" className="ts-btn-lg ts-primary" onClick={() => void save()}>
          Save site settings
        </button>
      </div>

      <div className="ts-sec-h">admin password</div>
      <div className="settings-inline-form">
        <div className="settings-field">
          <label htmlFor="pw-current">Current password</label>
          <input
            id="pw-current"
            type="password"
            className="mf-input"
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
            autoComplete="current-password"
          />
        </div>
        <div className="settings-field">
          <label htmlFor="pw-new">New password</label>
          <input
            id="pw-new"
            type="password"
            className="mf-input"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            autoComplete="new-password"
            minLength={8}
          />
        </div>
        <div className="settings-field">
          <label htmlFor="pw-confirm">Confirm new password</label>
          <input
            id="pw-confirm"
            type="password"
            className="mf-input"
            value={pwConfirm}
            onChange={(e) => setPwConfirm(e.target.value)}
            autoComplete="new-password"
            minLength={8}
          />
        </div>
        {pwError && <div className="ts-toggle-sub" style={{ color: "var(--warn)", marginBottom: "10px" }}>{pwError}</div>}
        {pwSaved && <div className="ts-toggle-sub" style={{ color: "var(--acc)", marginBottom: "10px" }}>Password changed.</div>}
        <button
          type="button"
          className="ts-btn-lg ts-primary"
          disabled={pwBusy || !currentPw || !newPw || !pwConfirm}
          onClick={() => void submitPasswordChange()}
        >
          {pwBusy ? "Changing…" : "Change password"}
        </button>
      </div>
    </AdminSettingsShell>
  );
}

function LogoPicker({
  label,
  hint,
  url,
  busy,
  inputRef,
  onPick,
  onClear,
}: {
  label: string;
  hint: string;
  url: string | null;
  busy: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="ts-logo-card">
      <div className="ts-logo-preview" onClick={() => inputRef.current?.click()}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded asset, arbitrary origin/size, not an optimizable static import
          <img src={url} alt={`${label} preview`} />
        ) : (
          <span className="ts-logo-empty">{busy ? "Uploading…" : "Click to upload"}</span>
        )}
      </div>
      <div className="ts-logo-meta">
        <span className="ts-font-card-name">{label}</span>
        <span className="ts-toggle-sub">{hint}</span>
        <div className="ts-logo-actions">
          <button type="button" className="ts-btn" onClick={() => inputRef.current?.click()}>
            {url ? "replace" : "upload"}
          </button>
          {url && (
            <button type="button" className="ts-btn" onClick={onClear}>
              clear
            </button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
