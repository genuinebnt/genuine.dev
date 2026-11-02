"use client";

import { useEffect, useState } from "react";
import { Segmented } from "../../../../components/admin/settings/controls";
import {
  adminEmailPreview,
  adminNewsletterStats,
  adminSendTestEmail,
  type EmailPreview,
  type EmailTemplate,
} from "../../../../lib/admin/client";
import { DEFAULT_SITE_PROFILE, fetchSiteProfile } from "../../../../lib/siteProfile";

const TEMPLATES: { value: EmailTemplate; label: string }[] = [
  { value: "new-post", label: "New post" },
  { value: "confirm", label: "Confirm" },
];

/** Settings → Newsletter (docs/redesign `Email`): what subscribers receive, in a light and a dark mail client. */
export default function NewsletterSettingsPage() {
  const [template, setTemplate] = useState<EmailTemplate>("new-post");
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subscribers, setSubscribers] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [sender, setSender] = useState(DEFAULT_SITE_PROFILE.brand);

  useEffect(() => {
    void fetchSiteProfile().then((profile) => setSender(profile.brand));
    void adminNewsletterStats()
      .then((stats) => setSubscribers(stats.confirmed))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setError(null);
    setPreview(null);
    adminEmailPreview(template).then(setPreview, () =>
      setError(template === "new-post" ? "Publish a post to preview this email." : "Couldn't render this email."),
    );
  }, [template]);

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
