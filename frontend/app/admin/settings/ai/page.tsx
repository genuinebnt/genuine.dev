"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import { getToken } from "../../../../lib/auth";
import {
  adminGetAiSettings,
  adminPutAiSettings,
  adminGetEmbeddingSettings,
  adminPutEmbeddingSettings,
  adminReindexEmbeddings,
  type AiProviderKind,
  type EmbeddingProviderKind,
} from "../../../../lib/admin/client";

const PROVIDERS: { id: AiProviderKind; label: string }[] = [
  { id: "anthropic", label: "Anthropic" },
  { id: "openai", label: "OpenAI" },
  { id: "openai-compatible", label: "OpenAI-compatible" },
];

const EMBEDDING_PROVIDERS: { id: EmbeddingProviderKind; label: string }[] = [
  { id: "voyage", label: "Voyage AI" },
  { id: "openai", label: "OpenAI" },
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

  const [embedProvider, setEmbedProvider] = useState<EmbeddingProviderKind>("voyage");
  const [embedModel, setEmbedModel] = useState("");
  const [embedMaskedKey, setEmbedMaskedKey] = useState<string | null>(null);
  const [embedNewKey, setEmbedNewKey] = useState("");
  const [embedSaving, setEmbedSaving] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [embedSavedAt, setEmbedSavedAt] = useState<number | null>(null);
  const [reindexing, setReindexing] = useState(false);
  const [reindexResult, setReindexResult] = useState<string | null>(null);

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
    adminGetEmbeddingSettings()
      .then((settings) => {
        setEmbedProvider(settings.provider);
        setEmbedModel(settings.model);
        setEmbedMaskedKey(settings.api_key_masked);
      })
      .catch(() => setEmbedError("Could not load embedding settings."));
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

  async function saveEmbedding() {
    setEmbedSaving(true);
    setEmbedError(null);
    try {
      await adminPutEmbeddingSettings({
        provider: embedProvider,
        model: embedModel,
        ...(embedNewKey.trim() ? { api_key: embedNewKey.trim() } : {}),
      });
      const fresh = await adminGetEmbeddingSettings();
      setEmbedMaskedKey(fresh.api_key_masked);
      setEmbedNewKey("");
      setEmbedSavedAt(Date.now());
    } catch {
      setEmbedError("Save failed — check the model and try again.");
    } finally {
      setEmbedSaving(false);
    }
  }

  async function runReindex() {
    setReindexing(true);
    setReindexResult(null);
    try {
      const { documents, failed } = await adminReindexEmbeddings();
      setReindexResult(
        failed > 0
          ? `Reindexed ${documents} documents, ${failed} failed (check the embedding provider is configured).`
          : `Reindexed ${documents} documents.`,
      );
    } catch {
      setReindexResult("Reindex failed to start.");
    } finally {
      setReindexing(false);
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
            placeholder="sk-…"
            autoComplete="off"
          />
          {maskedKey && (
            <span className="settings-hint">Current: {maskedKey} — leave blank to keep</span>
          )}
        </div>

        {error && <div className="ts-error">{error}</div>}

        <button type="button" className="ts-btn-lg ts-primary" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save AI settings"}
        </button>
        {savedAt && !saving && !error && <span className="ts-saved-note">Saved.</span>}
      </div>

      <div className="ts-sec-h">embeddings</div>
      <div className="ts-page-sub">
        Powers retrieval (RAG) — the AI grounding chat/suggest answers in your actual site
        content instead of just titles. Anthropic has no embeddings API, so this is configured
        separately from the chat provider above.
      </div>
      <div className="settings-inline-form">
        <div className="settings-field">
          <label>Provider</label>
          <div className="reading-prefs-row">
            {EMBEDDING_PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`ts-btn${embedProvider === p.id ? " ts-edit" : ""}`}
                onClick={() => setEmbedProvider(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-field">
          <label htmlFor="embed-model">Model</label>
          <input
            id="embed-model"
            className="mf-input"
            value={embedModel}
            onChange={(e) => setEmbedModel(e.target.value)}
            placeholder="voyage-3.5"
          />
        </div>

        <div className="settings-field">
          <label htmlFor="embed-key">API key</label>
          <input
            id="embed-key"
            className="mf-input"
            type="password"
            value={embedNewKey}
            onChange={(e) => setEmbedNewKey(e.target.value)}
            placeholder="pa-…"
            autoComplete="off"
          />
          {embedMaskedKey && (
            <span className="settings-hint">Current: {embedMaskedKey} — leave blank to keep</span>
          )}
        </div>

        {embedError && <div className="ts-error">{embedError}</div>}

        <button
          type="button"
          className="ts-btn-lg ts-primary"
          onClick={saveEmbedding}
          disabled={embedSaving}
        >
          {embedSaving ? "Saving…" : "Save embedding settings"}
        </button>
        {embedSavedAt && !embedSaving && !embedError && (
          <span className="ts-saved-note">Saved.</span>
        )}

        <div className="settings-field settings-field--section">
          <label>Reindex</label>
          <div className="ts-page-sub" style={{ marginTop: 0 }}>
            Re-chunks and re-embeds every document — needed once after configuring a provider for
            the first time, or after switching providers/models. New saves keep themselves current
            automatically.
          </div>
          <button
            type="button"
            className="ts-btn-lg"
            onClick={runReindex}
            disabled={reindexing}
          >
            {reindexing ? "Reindexing…" : "Reindex all content"}
          </button>
          {reindexResult && <span className="ts-saved-note">{reindexResult}</span>}
        </div>
      </div>
    </AdminSettingsShell>
  );
}
