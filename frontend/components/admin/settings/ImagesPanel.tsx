"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { adminGetImageSettings, adminPutImageSettings, centsWords, type ImageSettings } from "../../../lib/admin/images";
import SettingField from "./SettingField";
import { SecretField, Switch } from "./controls";

/**
 * Image generation (board A5, N15): off by default, a daily cap, the provider's endpoint and model, and its own key. The
 * switch and the key save on their own; the other fields save together so a half-typed cap is never stored.
 */
export function ImagesPanel() {
  const [saved, setSaved] = useState<ImageSettings | null>(null);
  const [cap, setCap] = useState("10");
  const [cost, setCost] = useState("4");
  const [model, setModel] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const view = await adminGetImageSettings();
    setSaved(view);
    setCap(String(view.daily_cap));
    setCost(String(view.cost_cents_each));
    setModel(view.model);
    setEndpoint(view.base_url ?? "");
  }, []);
  useEffect(() => {
    void load().catch(() => setError("Couldn't load the image settings."));
  }, [load]);

  const form = (): { daily_cap: number; cost_cents_each: number } | null => {
    const daily_cap = Number(cap);
    const cost_cents_each = Number(cost);
    if (!Number.isInteger(daily_cap) || daily_cap < 1 || daily_cap > 100) {
      setError("The daily cap is a whole number from 1 to 100.");
      return null;
    }
    if (!Number.isFinite(cost_cents_each) || cost_cents_each < 0 || cost_cents_each > 100) {
      setError("The price per picture is from 0 to 100 cents.");
      return null;
    }
    return { daily_cap, cost_cents_each };
  };

  async function save(change: { on?: boolean; api_key?: string }) {
    if (!saved) return;
    const numbers = form();
    if (!numbers) throw new Error("invalid");
    setError(null);
    setBusy(true);
    try {
      await adminPutImageSettings({ on: change.on ?? saved.on, ...numbers, base_url: endpoint.trim() || null, model, ...(change.api_key !== undefined ? { api_key: change.api_key } : {}) });
      await load();
    } catch (failure) {
      setError(failureReason(failure, "Couldn't save the image settings."));
      throw new Error("save failed");
    } finally {
      setBusy(false);
    }
  }

  const changed = saved !== null && (cap !== String(saved.daily_cap) || cost !== String(saved.cost_cents_each) || model !== saved.model || endpoint !== (saved.base_url ?? ""));

  return (
    <section className="ly-pn set-pn" aria-label="Images" data-tile="images-settings">
      <h5 className="ly-pnh">
        <span>Images</span>
        <span className="set-sub">{saved?.on ? "On" : "Off"}</span>
      </h5>
      <SettingField
        id="images-on"
        label="Image generation"
        help="Off: the editor offers only the vector options. On: your draft's text goes to the image provider, after the secret scrubber, whenever you press Generate."
        error={error}
      >
        <Switch on={saved?.on ?? false} label="Image generation" disabled={!saved || busy} onChange={(next) => void save({ on: next }).catch(() => undefined)} />
      </SettingField>
      {saved && (
        <SecretField
          id="images-key"
          label="Image provider key"
          masked={saved.key_hint}
          placeholder="sk-…"
          help="A second key, not the writing model's."
          onSave={(key) => save({ api_key: key })}
        />
      )}
      <SettingField id="images-cap" label="Daily cap" help="Pictures a day, counted from midnight UTC. The monthly AI cap applies as well.">
        <input {...fieldProps("number")} id="images-cap" className="k-inp" style={{ width: 90 }} value={cap} onChange={(event) => setCap(event.target.value)} />
      </SettingField>
      <SettingField id="images-cost" label="Price per picture" help={`Cents, from your provider's price list. ${saved ? `Shown on the card as “about ${centsWords(Number(cost) || 0)} each”.` : ""}`}>
        <input {...fieldProps("decimal")} id="images-cost" className="k-inp" style={{ width: 90 }} value={cost} onChange={(event) => setCost(event.target.value)} />
      </SettingField>
      <SettingField id="images-model" label="Model">
        <input {...fieldProps("text")} id="images-model" className="k-inp mono" value={model} onChange={(event) => setModel(event.target.value)} />
      </SettingField>
      <SettingField id="images-endpoint" label="Endpoint" help="Leave empty for the address shown. Any provider that answers the same images API works; it must be https.">
        <input {...fieldProps("url")} id="images-endpoint" className="k-inp mono" placeholder="https://api.openai.com" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} />
      </SettingField>
      {changed && (
        <div className="ab-btns">
          <button type="button" className="k-btn go sm" disabled={busy} onClick={() => void save({}).catch(() => undefined)}>
            Save
          </button>
          <button type="button" className="k-btn sm" disabled={busy} onClick={() => void load()}>
            Discard
          </button>
        </div>
      )}
    </section>
  );
}
