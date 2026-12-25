"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import LoadError from "../../../../components/admin/LoadError";
import { useLoadError } from "../../../../hooks/useLoadError";
import FailedEmailsPanel from "../../../../components/admin/settings/FailedEmailsPanel";
import SentPanel from "../../../../components/admin/settings/SentPanel";
import SubscribersPanel from "../../../../components/admin/settings/SubscribersPanel";
import DigestNotePanel from "../../../../components/admin/settings/DigestNotePanel";
import SettingField from "../../../../components/admin/settings/SettingField";
import { SettingsPicker } from "../../../../components/admin/settings/SettingsIndex";
import TestAction, { useTestAction } from "../../../../components/admin/settings/TestAction";
import { Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import {
  adminDigestSettings,
  adminEmailPreview,
  adminPutDigestSettings,
  adminSendTestEmail,
  type DigestSettings,
  type EmailPreview,
  type EmailTemplate,
  failureReason,
} from "../../../../lib/admin/client";
import { DEFAULT_SITE_PROFILE, fetchSiteProfile } from "../../../../lib/siteProfile";
import { formatDay, getTimeSettings } from "../../../../lib/dates";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { plural } from "../../../../lib/plural";
import ErrorNote from "../../../../components/ui/ErrorNote";
import { RowsWaiting } from "@/components/ui/Skeleton";

const TEMPLATES: { value: EmailTemplate; label: string }[] = [
  { value: "new-post", label: "New post" },
  { value: "confirm", label: "Confirm" },
  { value: "welcome", label: "Welcome" },
  { value: "digest", label: "Digest" },
];

const CADENCES: { value: DigestSettings["cadence"]; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

/** `Mon 3 Nov, 09:00 UTC`, the way the board states the next send. The send time is fixed in UTC, so the day is read in UTC too. */
function sendTime(iso: string): string {
  return `${formatDay(iso, { weekday: "short", settings: { ...getTimeSettings(), time_zone: "UTC" } })}, 09:00 UTC`;
}

/** Settings → Newsletter → Digest: whether the sign-up offers it, how often, and who chose it. */
function DigestPanel({
  settings,
  error,
  onChange,
}: {
  settings: DigestSettings;
  error: string | null;
  onChange: (next: Pick<DigestSettings, "enabled" | "cadence">) => void;
}) {
  return (
    <section className="ly-pn set-pn set-lead" aria-label="Digest">
      <h5 className="ly-pnh">
        <span>Digest</span>
        <span>{settings.subscribers.toLocaleString()} subscribers chose it</span>
      </h5>
      <SettingField
        id="digest-enabled"
        label="Offer a digest in place of one email per post"
        help="Subscribers pick it in the sign-up form or from any email's footer. Turn it off and everyone gets each post as it's published again."
        error={error}
      >
        <Switch on={settings.enabled} label="Offer a digest in place of one email per post" onChange={(enabled) => onChange({ enabled, cadence: settings.cadence })} />
      </SettingField>
      <SettingField
        id="digest-cadence"
        label="How often"
        help={
          <>
            {settings.enabled && (
              <>
                Next send <b>{sendTime(settings.next_send)}</b> · {plural(settings.posts_so_far, "post")} so
                far.{" "}
              </>
            )}
            It lists the posts of the period (their topics only, if they narrowed), plus what was most read. A period with no posts sends
            nothing.
          </>
        }
      >
        <Segmented label="How often" value={settings.cadence} options={CADENCES} onChange={(cadence) => onChange({ enabled: settings.enabled, cadence })} />
      </SettingField>
    </section>
  );
}

/** Sends the shown email to the owner; a new `template` starts it again from "Not tested". */
function SendTest({ template, preview }: { template: EmailTemplate; preview: EmailPreview | null }) {
  const sendsTo = preview?.test_to ?? undefined;
  const [sentTo, setSentTo] = useState<string | null>(null);
  const run = useCallback(async () => {
    setSentTo((await adminSendTestEmail(template)).sent_to);
  }, [template]);
  const [state, start] = useTestAction(run, sendFailureReason);
  return (
    <SettingField
      id="newsletter-test"
      label="Send a test"
      help={sentTo ? `Sent to ${sentTo}.` : sendsTo ? `Sends this email to ${sendsTo}.` : preview ? "Set MAIL_FROM on the server to send a test." : "Sends this email to you."}
    >
      {sendsTo && <TestAction state={state} onTest={start} label="Send test to me" />}
    </SettingField>
  );
}

const sendFailureReason = () => "The test didn't send. Check the mail settings on the server.";

/** Settings → Newsletter (docs/redesign `Email`): what subscribers receive, in a light and a dark mail client. */
export default function NewsletterSettingsPage() {
  const [template, setTemplate] = useState<EmailTemplate>("new-post");
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subscribers, setSubscribers] = useState<number | null>(null);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [sender, setSender] = useState(DEFAULT_SITE_PROFILE.brand);
  const [digest, setDigest] = useState<DigestSettings | null>(null);
  // A saved note changes the digest email, so its count re-renders the preview.
  const [noteSaves, setNoteSaves] = useState(0);

  useEffect(() => void fetchSiteProfile().then((profile) => setSender(profile.brand)), []);
  const { reason: digestUnread, failed, loaded } = useLoadError();
  const loadDigest = useCallback(() => {
    adminDigestSettings().then((settings) => {
      setDigest(settings);
      loaded();
    }, failed);
  }, [failed, loaded]);
  useEffect(loadDigest, [loadDigest]);
  useSiteChanges(["newsletter"], () => adminDigestSettings().then(setDigest, () => undefined));

  // The digest email follows the cadence, so a change re-renders it.
  const cadence = digest?.cadence;
  useEffect(() => {
    setError(null);
    setPreview(null);
    adminEmailPreview(template).then(setPreview, (err) => setError(failureReason(err, "This email couldn't be drawn. Try again.")));
  }, [template, cadence, noteSaves]);

  async function changeDigest(next: Pick<DigestSettings, "enabled" | "cadence">) {
    setDigestError(null);
    try {
      setDigest(await adminPutDigestSettings(next));
    } catch {
      setDigestError("The digest setting didn't save. Try again.");
    }
  }

  return (
    <div className="ly-page set-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin/settings">Settings</Link>
            <i>/</i>
            <span>Newsletter</span>
          </div>
          <h1 className="ly-h1">
            What subscribers <em className="rgb">receive.</em>
          </h1>
        </div>
        <SettingsPicker section="newsletter" />
        <span style={{ flex: 1 }} />
        {subscribers !== null && <span className="k-pill">{subscribers.toLocaleString()} subscribers</span>}
        <div style={{ minWidth: 220 }}>
          <Segmented label="Email" value={template} options={TEMPLATES} onChange={setTemplate} />
        </div>
      </div>
      <FailedEmailsPanel />
      <div className="ad-31 set-lead">
        <SubscribersPanel onCounted={setSubscribers} />
        <SentPanel />
      </div>
      {!digest && digestUnread && (
        <section className="ly-pn set-pn set-lead">
          <LoadError title="The digest settings could not be loaded" reason={digestUnread} onRetry={loadDigest} />
        </section>
      )}
      {!digest && !digestUnread && (
        <section className="ly-pn set-pn set-lead">
          <RowsWaiting of="the digest settings" count={2} />
        </section>
      )}
      {digest && <DigestPanel settings={digest} error={digestError} onChange={(next) => void changeDigest(next)} />}
      <DigestNotePanel goesOut={digest?.enabled ? sendTime(digest.next_send) : null} onSaved={() => setNoteSaves((count) => count + 1)} />
      <section className="ly-pn set-pn set-lead" aria-label="Test email">
        <h5 className="ly-pnh">
          <span>Test email</span>
        </h5>
        <SendTest key={template} template={template} preview={preview} />
      </section>
      {error ? (
        <ErrorNote>{error}</ErrorNote>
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
      {!preview && (
        <div className="set-wait">
          <RowsWaiting of={scheme === "lt" ? "the email" : undefined} count={5} height={18} />
        </div>
      )}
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
