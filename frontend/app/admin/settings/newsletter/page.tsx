"use client";

import { useEffect, useState } from "react";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import {
  adminDigestSettings,
  adminEmailPreview,
  adminNewsletterStats,
  adminPutDigestSettings,
  adminSendTestEmail,
  type DigestSettings,
  type EmailPreview,
  type EmailTemplate,
} from "../../../../lib/admin/client";
import { DEFAULT_SITE_PROFILE, fetchSiteProfile } from "../../../../lib/siteProfile";

const TEMPLATES: { value: EmailTemplate; label: string }[] = [
  { value: "new-post", label: "New post" },
  { value: "confirm", label: "Confirm" },
  { value: "digest", label: "Digest" },
];

const CADENCES: { value: DigestSettings["cadence"]; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

/** `Mon 3 Nov, 09:00 UTC`, the way the board states the next send. */
function sendTime(iso: string): string {
  return `${new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}, 09:00 UTC`;
}

/** Settings → Newsletter → Digest: whether the sign-up offers it, how often, and who chose it. */
function DigestPanel({ settings, onChange }: { settings: DigestSettings; onChange: (next: Pick<DigestSettings, "enabled" | "cadence">) => void }) {
  return (
    <section className="ly-pn dg-set" aria-label="Digest">
      <h5 className="ly-pnh">
        <span>Digest</span>
        <span>{settings.subscribers.toLocaleString()} subscribers chose it</span>
      </h5>
      <div className="dg-row">
        <Switch on={settings.enabled} onChange={(enabled) => onChange({ enabled, cadence: settings.cadence })}>
          Offer a digest in place of one email per post
        </Switch>
        <Segmented
          label="How often"
          value={settings.cadence}
          options={CADENCES}
          onChange={(cadence) => onChange({ enabled: settings.enabled, cadence })}
        />
        {settings.enabled && (
          <span className="dg-next">
            Next send <b>{sendTime(settings.next_send)}</b> · {settings.posts_so_far} {settings.posts_so_far === 1 ? "post" : "posts"} so far
          </span>
        )}
      </div>
      <p className="dg-help">
        Subscribers pick it in the sign-up form or from any email&rsquo;s footer. It lists the posts of the period (their
        topics only, if they narrowed), plus what was most read. A period with no posts sends nothing. Turn the digest off
        and everyone gets each post as it&rsquo;s published again.
      </p>
    </section>
  );
}

/** Settings → Newsletter (docs/redesign `Email`): what subscribers receive, in a light and a dark mail client. */
export default function NewsletterSettingsPage() {
  const [template, setTemplate] = useState<EmailTemplate>("new-post");
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subscribers, setSubscribers] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [sender, setSender] = useState(DEFAULT_SITE_PROFILE.brand);
  const [digest, setDigest] = useState<DigestSettings | null>(null);

  useEffect(() => {
    void fetchSiteProfile().then((profile) => setSender(profile.brand));
    void adminNewsletterStats()
      .then((stats) => setSubscribers(stats.confirmed))
      .catch(() => {});
    void adminDigestSettings()
      .then(setDigest)
      .catch(() => {});
  }, []);

  // The digest email follows the cadence, so a change re-renders it.
  const cadence = digest?.cadence;
  useEffect(() => {
    setError(null);
    setPreview(null);
    adminEmailPreview(template).then(setPreview, () =>
      setError(template === "confirm" ? "Couldn't render this email." : "Publish a post to preview this email."),
    );
  }, [template, cadence]);

  async function changeDigest(next: Pick<DigestSettings, "enabled" | "cadence">) {
    try {
      setDigest(await adminPutDigestSettings(next));
    } catch {
      setSent("The digest setting didn't save. Try again.");
    }
  }

  async function sendTest() {
    setSending(true);
    setSent(null);
    try {
      setSent(`Sent to ${(await adminSendTestEmail(template)).sent_to}.`);
    } catch {
      setSent("The test didn't send. Check the mail settings on the server.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="ly-page set-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <span>Settings</span>
            <i>/</i>
            <span>Newsletter</span>
          </div>
          <h1 className="ly-h1">
            What subscribers <em className="rgb">receive.</em>
          </h1>
        </div>
        <span style={{ flex: 1 }} />
        {subscribers !== null && <span className="k-pill">{subscribers.toLocaleString()} subscribers</span>}
        <div style={{ minWidth: 220 }}>
          <Segmented label="Email" value={template} options={TEMPLATES} onChange={setTemplate} />
        </div>
        <button
          type="button"
          className="k-btn xs"
          disabled={sending || !preview?.test_to}
          data-tip={preview?.test_to ? `Send to ${preview.test_to}` : "Set MAIL_FROM on the server to send a test"}
          onClick={() => void sendTest()}
        >
          {sending ? "Sending…" : "Send test to me"}
        </button>
      </div>
      {sent && (
        <p className="k-help" role="status" style={{ margin: "0 0 12px" }}>
          {sent}
        </p>
      )}
      {digest && <DigestPanel settings={digest} onChange={(next) => void changeDigest(next)} />}
      {error ? (
        <p className="k-help err">{error}</p>
      ) : (
        <div className="set-em">
          <MailClient scheme="lt" sender={sender} preview={preview} />
          <MailClient scheme="dk" sender={sender} preview={preview} />
        </div>
      )}
    </div>
  );
}

function MailClient({ scheme, sender, preview }: { scheme: "lt" | "dk"; sender: string; preview: EmailPreview | null }) {
  const [height, setHeight] = useState(640);
  const html = preview ? (scheme === "lt" ? preview.light : preview.dark) : "";

  return (
    <section className={`set-client ${scheme}`} aria-label={scheme === "lt" ? "Light mail client" : "Dark mail client"}>
      <div className="set-inbox">
        <span className="set-av" aria-hidden="true">
          <span>
            <i style={{ background: "#d99a5b" }} />
            <i style={{ background: "#a58be0" }} />
            <i style={{ background: "#5fc79a" }} />
            <i className="o" />
          </span>
        </span>
        <span>
          <b>{sender}</b>
          {preview?.subject} {preview?.preheader && <small>— {preview.preheader}</small>}
        </span>
        <small>now</small>
      </div>
      {preview && (
        <iframe
          title={`${preview.subject}, ${scheme === "lt" ? "light" : "dark"}`}
          // Links open in a new tab; nothing in the email runs script.
          srcDoc={html.replace("<head>", '<head><base target="_blank">')}
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          style={{ height }}
          onLoad={(e) => {
            const doc = e.currentTarget.contentDocument;
            if (doc) setHeight(doc.documentElement.scrollHeight);
          }}
        />
      )}
    </section>
  );
}
