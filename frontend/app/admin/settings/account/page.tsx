"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { SettingsRow } from "../../../../components/admin/settings/SettingsList";
import IconButton from "../../../../components/ui/IconButton";
import { useConfirm } from "../../../../components/ui/ConfirmDialog";
import { showToast } from "../../../../lib/toast";
import { failureReason, signOutEverywhere } from "../../../../lib/admin/client";
import { ago } from "../../../../lib/agent/time";
import { addPasskey, deviceName, listPasskeys, removePasskey, supportsPasskeys, type Passkey } from "../../../../lib/passkeys";
import { deviceLine, endDevice, listDevices, type SignedInDevice } from "../../../../lib/sessions";
import { changePassword } from "../../../../lib/siteProfile";
import { formatDay } from "../../../../lib/dates";

/** Settings → Your account (docs/redesign board 27, M207). */
export default function AccountSettingsPage() {
  return (
    <SettingsFrame section="account">
      <PassphrasePanel />
      <SessionsPanel />
      <PasskeysPanel />
    </SettingsFrame>
  );
}

/** Ends every session, this browser's included, then gives this browser a fresh one so the owner stays in. */
function SessionsPanel() {
  const confirm = useConfirm();
  const [done, setDone] = useState(false);
  const [devices, setDevices] = useState<SignedInDevice[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    listDevices().then(setDevices, () => setFailed(true));
  }, [done]);

  async function end(device: SignedInDevice) {
    const ok = await confirm({
      title: `Sign out ${deviceName(device.user_agent)}?`,
      body: "That device stops working at its next request. Signing in again there takes the passphrase or a passkey.",
      confirmLabel: "Sign out",
      danger: true,
    });
    if (!ok) return;
    try {
      await endDevice(device.id);
      setDevices((current) => (current ?? []).filter((other) => other.id !== device.id));
      showToast({ text: "Signed that device out" });
    } catch (err) {
      showToast({ text: failureReason(err, "Couldn't sign that device out."), tone: "error" });
    }
  }

  function ask() {
    void confirm({
      title: "Sign out everywhere",
      body: "Every browser signed in as you stops working at once, including a stolen session. This browser stays signed in.",
      confirmLabel: "Sign out everywhere",
      danger: true,
      strength: "passphrase",
      run: async (passphrase) => {
        await signOutEverywhere(passphrase);
        setDone(true);
        showToast({ text: "Signed out everywhere else" });
      },
    });
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Sessions</span>
      </h5>
      <SettingField
        id="sign-out-everywhere"
        label="Signed-in browsers"
        help={done ? "Every other browser was signed out just now." : "Sessions last a day. Use this if a device was lost or a session may have leaked."}
      >
        <button className="set-btn" type="button" onClick={ask}>
          Sign out everywhere
        </button>
      </SettingField>
      {failed && <p className="k-help err">Couldn&rsquo;t load the signed-in devices.</p>}
      {devices?.map((device) => (
        <SettingsRow
          key={device.id}
          meta={
            device.current ? (
              <span className="k-pill c k-st-pub">This device</span>
            ) : (
              <>
                <span className="k-cap">seen {ago(device.last_seen_at)}</span>
                <button className="set-btn" type="button" onClick={() => void end(device)}>
                  Sign out
                </button>
              </>
            )
          }
        >
          <span className="set-name">{deviceLine(device)}</span>
        </SettingsRow>
      ))}
    </section>
  );
}

/** Passkeys (M207, M256): this device's own way in, next to the passphrase and never instead of it. */
function PasskeysPanel() {
  const confirm = useConfirm();
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [failed, setFailed] = useState(false);
  const supported = supportsPasskeys();

  useEffect(() => {
    listPasskeys().then(setKeys, () => setFailed(true));
  }, []);

  function add() {
    void confirm({
      title: "Add a passkey",
      body: "This device will ask for its fingerprint, face or screen lock. Your passphrase keeps working.",
      confirmLabel: "Add passkey",
      strength: "passphrase",
      run: async (passphrase) => {
        try {
          const made = await addPasskey(passphrase);
          setKeys((current) => [...(current ?? []), made]);
          showToast({ text: `Passkey added: ${made.name}` });
        } catch (err) {
          if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")) {
            throw new Error("The device did not confirm. Try again.");
          }
          throw err;
        }
      },
    });
  }

  async function remove(key: Passkey) {
    const ok = await confirm({
      title: `Remove ${key.name}?`,
      body: "That device can no longer sign in with it. You can add it again later.",
      confirmLabel: "Remove passkey",
      danger: true,
    });
    if (!ok) return;
    try {
      await removePasskey(key.id);
      setKeys((current) => (current ?? []).filter((other) => other.id !== key.id));
      showToast({ text: `Removed ${key.name}` });
    } catch (err) {
      showToast({ text: failureReason(err, "Couldn't remove the passkey."), tone: "error" });
    }
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Passkeys</span>
      </h5>
      <SettingField
        id="passkeys"
        label="Sign in with this device"
        help={supported ? "Instead of typing the passphrase. Each device keeps its own key; the server holds only the public half." : "This browser has no passkey support."}
        error={failed ? "Couldn't load your passkeys." : null}
      >
        <button className="set-btn p" type="button" disabled={!supported} onClick={add}>
          Add a passkey
        </button>
      </SettingField>
      {keys?.map((key) => (
        <SettingsRow
          key={key.id}
          meta={
            <>
              <span className="k-cap">{key.last_used_at ? `used ${shortDate(key.last_used_at)}` : "never used"}</span>
              <IconButton size="sm" label={`Remove ${key.name}`} onClick={() => void remove(key)}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="m4 4 8 8M12 4l-8 8" />
                </svg>
              </IconButton>
            </>
          }
        >
          <span className="set-name">{key.name}</span>
          <span className="k-cap">added {shortDate(key.created_at)}</span>
        </SettingsRow>
      ))}
    </section>
  );
}

function shortDate(iso: string): string {
  return formatDay(iso, { year: "always", local: true });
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
      <SettingField id="pw-current" label="Current" labelFor="pw-current-input" wide>
        <input {...fieldProps("password", { autoComplete: "current-password" })} id="pw-current-input" className="k-inp" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </SettingField>
      <SettingField id="pw-new" label="New" labelFor="pw-new-input" help="At least 8 characters." wide>
        <input {...fieldProps("password", { autoComplete: "new-password" })} id="pw-new-input" className="k-inp" type="password" value={next} onChange={(e) => setNext(e.target.value)} />
      </SettingField>
      <SettingField id="pw-confirm" label="New, again" labelFor="pw-confirm-input" wide error={message && !message.ok ? message.text : null}>
        <input {...fieldProps("password", { autoComplete: "new-password" })} id="pw-confirm-input" className="k-inp" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </SettingField>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button className="set-btn p" type="button" disabled={busy || !current || !next || !confirm} onClick={() => void submit()}>
          {busy ? "Changing…" : "Change passphrase"}
        </button>
        {message?.ok && <span className="k-help ok">{message.text}</span>}
      </div>
    </section>
  );
}
