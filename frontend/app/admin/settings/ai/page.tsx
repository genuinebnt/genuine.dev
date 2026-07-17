"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import { getToken } from "../../../../lib/auth";
import {
  adminGetAiSettings,
  adminPutAiSettings,
  type AiProviderKind,
} from "../../../../lib/admin/client";

const PROVIDERS: { id: AiProviderKind; label: string }[] = [
  { id: "anthropic", label: "Anthropic" },
  { id: "openai", label: "OpenAI" },
  { id: "openai-compatible", label: "OpenAI-compatible" },
];

export default function AdminAiSettingsPage() {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [provider, setProvider] = useState<AiProviderKind>("anthropic");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    adminGetAiSettings()
      .then((settings) => {
        setProvider(settings.provider);
        setModel(settings.model);
        setBaseUrl(settings.base_url ?? "");
        setMaskedKey(settings.api_key_masked);
        setLoaded(true);
      })
      .catch(() => setError("Could not load AI settings."));
  }, [router]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await adminPutAiSettings({
        provider,
        model,
        // Omit entirely (not even an empty string) when the field was left
        // blank — that's "keep the currently stored key", not "clear it".
        ...(newKey.trim() ? { api_key: newKey.trim() } : {}),
        base_url: provider === "openai-compatible" ? baseUrl : null,
      });
      const fresh = await adminGetAiSettings();
      setMaskedKey(fresh.api_key_masked);
      setNewKey("");
      setSavedAt(Date.now());
    } catch {
      setError("Save failed — check the model/base URL and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!loaded) {
    return (
      <AdminSettingsShell active="ai">
        <div className="ts-page-title">AI</div>
        <div className="ts-page-sub">Loading…</div>
      </AdminSettingsShell>
    );
  }

  return (
    <AdminSettingsShell active="ai">
      <div className="ts-page-title">AI</div>
      <div className="ts-page-sub">
        Provider, model, and API key for the editor&apos;s AI features. Admin-only — nothing here is
        visible to site visitors.
      </div>

      <div className="ts-sec-h">provider</div>
      <div className="settings-inline-form">
        <div className="settings-field">
          <label>Provider</label>
          <div className="reading-prefs-row">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`ts-btn${provider === p.id ? " ts-edit" : ""}`}
                onClick={() => setProvider(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-field">
          <label htmlFor="ai-model">Model</label>
          <input
            id="ai-model"
            className="mf-input"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="claude-sonnet-5"
          />
        </div>

        {provider === "openai-compatible" && (
          <div className="settings-field">
            <label htmlFor="ai-base-url">Base URL</label>
            <input
              id="ai-base-url"
              className="mf-input"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://your-server/v1"
            />
          </div>
        )}

        <div className="settings-field">
          <label htmlFor="ai-key">API key</label>
          <input
            id="ai-key"
            className="mf-input"
            type="password"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder={maskedKey ? `Current: ${maskedKey} — leave blank to keep` : "sk-…"}
            autoComplete="off"
          />
        </div>

        {error && <div className="ts-error">{error}</div>}

        <button type="button" className="ts-btn-lg ts-primary" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save AI settings"}
        </button>
        {savedAt && !saving && !error && <span className="ts-saved-note">Saved.</span>}
      </div>
    </AdminSettingsShell>
  );
}
