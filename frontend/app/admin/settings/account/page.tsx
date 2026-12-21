"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import StatusLabel from "../../../../components/ui/StatusLabel";
import { useConfirm } from "../../../../components/ui/ConfirmDialog";
import { showToast } from "../../../../lib/toast";
import { signOutEverywhere } from "../../../../lib/admin/client";
import { changePassword } from "../../../../lib/siteProfile";

/** Settings → Your account (docs/redesign board 27, M207). */
export default function AccountSettingsPage() {
  return (
    <SettingsFrame section="account">
      <PassphrasePanel />
      <SessionsPanel />
    </SettingsFrame>
  );
}

/** Ends every session, this browser's included, then gives this browser a fresh one so the owner stays in. */
function SessionsPanel() {
  const confirm = useConfirm();
  const [done, setDone] = useState(false);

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
      <SettingField id="passkeys" label="Passkeys" help="Sign in with this device instead of typing the passphrase.">
        <StatusLabel kind="planned" />
      </SettingField>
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
