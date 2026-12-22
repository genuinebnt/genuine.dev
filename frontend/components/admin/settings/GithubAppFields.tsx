"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useRef, useState } from "react";
import SettingField from "./SettingField";
import TestAction, { useTestAction } from "./TestAction";
import { SecretField } from "./controls";
import {
  adminCheckDiscussions,
  adminDiscussionsApp,
  adminPutDiscussionsApp,
  failureReason,
  type DiscussionsApp,
} from "../../../lib/admin/client";

const reasonOf = (error: unknown) => failureReason(error, "GitHub could not be checked");

/** The GitHub App readers sign in through. Each value saves on its own, so secrets are sent once. */
export default function GithubAppFields() {
  const [app, setApp] = useState<DiscussionsApp | null>(null);
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState<{ row: "client" | "key"; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const run = useCallback(async () => void (await adminCheckDiscussions()), []);
  const [check, startCheck] = useTestAction(run, reasonOf);

  useEffect(() => {
    void adminDiscussionsApp().then((loaded) => {
      setApp(loaded);
      setClientId(loaded.client_id);
    }, () => {});
  }, []);

  if (!app) return null;

  async function save(update: { client_secret?: string; private_key?: string }) {
    setError(null);
    setApp(await adminPutDiscussionsApp({ client_id: clientId.trim(), ...update }));
  }
  const saveFrom = (row: "client" | "key", update: { private_key?: string }) =>
    void save(update).catch((failure) => setError({ row, text: failureReason(failure, "Not saved.") }));

  return (
    <>
      <SettingField id="app-client-id" label="App client ID" labelFor="app-client-id-input" help="On the App's page on GitHub." error={error?.row === "client" ? error.text : null} wide>
        <div className="k-inpw" style={{ "--pr": "70px" } as React.CSSProperties}>
          <input {...fieldProps("code")} id="app-client-id-input" className="k-inp mono" placeholder="Iv23li…" value={clientId} onChange={(e) => setClientId(e.target.value)} />
          <span className="suf">
            <button className="set-btn" type="button" disabled={clientId.trim() === app.client_id} onClick={() => saveFrom("client", {})}>
              Save
            </button>
          </span>
        </div>
      </SettingField>
      <SecretField
        id="app-client-secret"
        label="App client secret"
        masked={app.secret_hint ? `••••••••••••••••${app.secret_hint}` : null}
        placeholder="Paste the secret"
        onSave={(secret) => save({ client_secret: secret })}
      />
      <SettingField id="app-key" label="App private key" help="The .pem file GitHub downloads. Stored on the server. Never sent back." error={error?.row === "key" ? error.text : null}>
        <span className="k-cap">{app.has_private_key ? "Saved" : "Not set"}</span>
        <button className="set-btn" type="button" onClick={() => file.current?.click()}>
          {app.has_private_key ? "Replace" : "Choose file"}
        </button>
        <input
          ref={file}
          type="file"
          accept=".pem"
          hidden
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) void chosen.text().then((key) => saveFrom("key", { private_key: key }));
            e.target.value = "";
          }}
        />
      </SettingField>
      <SettingField
        id="app-check"
        label="Connection"
        help={
          <>
            The App&rsquo;s callback URL is <code style={{ overflowWrap: "anywhere" }}>{app.callback_url}</code>
          </>
        }
      >
        <TestAction state={check} onTest={startCheck} label="Check" />
      </SettingField>
    </>
  );
}
