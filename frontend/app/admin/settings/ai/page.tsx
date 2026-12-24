"use client";

import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingsTabs from "../../../../components/admin/settings/SettingsTabs";
import { DataPanels } from "../../../../components/admin/settings/DataPanels";
import { RulesPanel } from "../../../../components/admin/settings/RulesPanel";
import SettingField from "../../../../components/admin/settings/SettingField";
import TestAction, { useTestAction } from "../../../../components/admin/settings/TestAction";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { AudiencesPanel } from "../../../../components/admin/settings/AudiencesPanel";
import { ProactivePanel } from "../../../../components/admin/settings/ProactivePanel";
import { StylePanel } from "../../../../components/admin/settings/StylePanel";
import { VoicePanel } from "../../../../components/admin/settings/VoicePanel";
import { TestCasesPanel } from "../../../../components/admin/settings/TestCasesPanel";
import { ImagesPanel } from "../../../../components/admin/settings/ImagesPanel";
import { AlonePanel } from "../../../../components/admin/settings/AlonePanel";
import { ChangesPanel } from "../../../../components/admin/settings/ChangesPanel";
import { KeyLimitsPanel } from "../../../../components/admin/settings/KeyLimitsPanel";
import { ModelsPanel } from "../../../../components/admin/settings/ModelsPanel";
import { RunLimitsPanel } from "../../../../components/admin/settings/RunLimitsPanel";
import { McpPanel } from "../../../../components/admin/settings/McpPanel";
import { InboxSettingsPanel } from "../../../../components/admin/settings/InboxSettingsPanel";
import { SecretField, Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import {
  adminGetAiFeatures,
  adminGetAiSettings,
  adminGetAiUsage,
  adminGetEmbeddingSettings,
  adminGetReferenceSearch,
  adminIndexStatus,
  adminPauseReindex,
  adminPutAiFeatures,
  adminPutAiSettings,
  adminPutEmbeddingSettings,
  adminPutReferenceSearch,
  adminReindex,
  adminTestAi,
  type AiFeature,
  type AiFeaturesView,
  type AiProviderKind,
  type AiSettingsView,
  type ModelSharing,
  type AiUsageSummary,
  type EmbeddingProviderKind,
  type EmbeddingSettingsView,
  type IndexStatus,
  type ReferenceSearchProvider,
  type ReferenceSearchView,
} from "../../../../lib/admin/client";
import { refreshAssistantOn } from "../../../../lib/agent/available";
import { refreshAiGate } from "../../../../lib/ai/useAiGate";
import { FEATURE_COPY, MAX_REFERENCE_SEARCHES_PER_DAY, MAX_WEB_SEARCHES_PER_DAY, formatCost, parseWholeIn, testFailureReason } from "../../../../lib/admin/aiSettings";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import Meter from "../../../../components/ui/Meter";

const USUAL_SHARING: ModelSharing = { readers_may_use_main: false, small_jobs: "readers" };

const READERS_FALLBACK: { value: "wait" | "main"; label: string }[] = [
  { value: "wait", label: "Ask to try later" },
  { value: "main", label: "Use your model" },
];

const SMALL_JOBS: { value: ModelSharing["small_jobs"]; label: string }[] = [
  { value: "readers", label: "Readers' model" },
  { value: "main", label: "Your model" },
];

const PROVIDERS: { value: AiProviderKind; label: string }[] = [
  { value: "anthropic", label: "Anthropic" },
  { value: "openai", label: "OpenAI" },
  { value: "gemini", label: "Gemini" },
  { value: "openai-compatible", label: "Compatible" },
];

const EMBEDDING_PROVIDERS: { value: EmbeddingProviderKind; label: string }[] = [
  { value: "voyage", label: "Voyage AI" },
  { value: "openai", label: "OpenAI" },
  { value: "gemini", label: "Gemini" },
];

/** What a fresh pick of each provider starts with: the model, and what its key looks like. */
const EMBEDDING_DEFAULTS: Record<EmbeddingProviderKind, { model: string; keyHint: string }> = {
  voyage: { model: "voyage-3.5", keyHint: "pa-…" },
  openai: { model: "text-embedding-3-large", keyHint: "sk-…" },
  gemini: { model: "gemini-embedding-001", keyHint: "AIza…" },
};

const SEARCH_PROVIDERS: { value: ReferenceSearchProvider; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "brave", label: "Brave Search" },
  { value: "tavily", label: "Tavily" },
];


export default function AiSettingsPage() {
  const [features, setFeatures] = useState<AiFeaturesView | null>(null);
  const [usage, setUsage] = useState<AiUsageSummary | null>(null);
  const [connected, setConnected] = useState<boolean>(false);
  const [voiceVersion, setVoiceVersion] = useState(0);

  const refreshUsage = useCallback(() => void adminGetAiUsage().then(setUsage).catch(() => {}), []);

  useEffect(() => {
    void adminGetAiFeatures().then(setFeatures);
    refreshUsage();
  }, [refreshUsage]);

  const onCount = features?.features.filter((f) => f.on).length ?? 0;
  const total = features?.features.length ?? 0;
  const cap = (features?.monthly_cap_cents ?? 0) / 100;
  const spent = usage?.month_spend_usd ?? 0;
  const aiOn = connected && onCount > 0;

  return (
    <SettingsFrame
      section="ai"
      tiles={[
        {
          label: "AI",
          value: aiOn ? "On" : "Off",
          small: (
            <>
              {aiOn && <span className="ly-dotp" />}
              {onCount} of {total} features
            </>
          ),
          hot: aiOn,
          color: "var(--vio)",
        },
        { label: "This month", value: formatCost(spent), small: `of ${formatCost(cap)} cap` },
      ]}
    >
      <SettingsTabs
        label="AI settings"
        tabs={[
          {
            id: "overview",
            label: "Overview",
            panel: (
              <>
                {features && <BudgetPanel features={features} spent={spent} onChange={setFeatures} />}
                <TestCasesPanel />
              </>
            ),
          },
          {
            id: "models",
            label: "Models",
            panel: (
              <>
                <ModelPanel onConnected={setConnected} onCall={refreshUsage} />
                <ModelsPanel />
                <EmbeddingsPanel onCall={refreshUsage} />
                <KeyLimitsPanel />
                <ReferenceSearchPanel />
                <ImagesPanel />
              </>
            ),
          },
          {
            id: "helps",
            label: "Where it helps",
            panel: (
              <>
                {features && <FeaturesPanel title="For you" readers={false} features={features} onChange={setFeatures} />}
                <ProactivePanel />
                {features && <FeaturesPanel title="For readers" readers features={features} onChange={setFeatures} />}
                {features && <AudiencesPanel features={features} onChange={setFeatures} />}
              </>
            ),
          },
          {
            id: "writing",
            label: "Writing",
            panel: (
              <>
                <StylePanel key={voiceVersion} />
                <VoicePanel onChange={() => setVoiceVersion((n) => n + 1)} />
                <RulesPanel />
              </>
            ),
          },
          {
            id: "permissions",
            label: "Permissions",
            panel: (
              <>
                <AlonePanel />
                {features && <ChangesPanel features={features} onChange={setFeatures} />}
                <InboxSettingsPanel />
                <RunLimitsPanel />
                <McpPanel />
              </>
            ),
          },
          { id: "data", label: "Data", panel: <DataPanels /> },
        ]}
      />
    </SettingsFrame>
  );
}

function ModelPanel({ onConnected, onCall }: { onConnected: (on: boolean) => void; onCall: () => void }) {
  const [saved, setSaved] = useState<AiSettingsView | null>(null);
  const [provider, setProvider] = useState<AiProviderKind>("anthropic");
  const [model, setModel] = useState("");
  const [fastModel, setFastModel] = useState("");
  const [sharing, setSharing] = useState<ModelSharing>(USUAL_SHARING);
  const [baseUrl, setBaseUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const view = await adminGetAiSettings();
    setSaved(view);
    setProvider(view.provider);
    setModel(view.model);
    setFastModel(view.fast_model ?? "");
    setSharing(view.sharing);
    setBaseUrl(view.base_url ?? "");
    onConnected(Boolean(view.api_key_masked));
  }, [onConnected]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(apiKey?: string) {
    setSaving(true);
    setError(null);
    try {
      await adminPutAiSettings({
        provider,
        model: model.trim(),
        fast_model: fastModel.trim() || null,
        sharing,
        base_url: provider === "openai-compatible" ? baseUrl : null,
        ...(apiKey !== undefined ? { api_key: apiKey } : {}),
      });
      await load();
      void refreshAiGate();
    } catch {
      setError("check the model");
      throw new Error("save failed");
    } finally {
      setSaving(false);
    }
  }

  // A Base URL typed under another provider is hidden, so it is not a change the owner can see or reset.
  const showsBaseUrl = provider === "openai-compatible";
  const draft = { provider, model, fastModel: fastModel.trim(), readersMayUseMain: sharing.readers_may_use_main, smallJobs: sharing.small_jobs, baseUrl: showsBaseUrl ? baseUrl : "" };
  const savedDraft = saved
    ? { provider: saved.provider, model: saved.model, fastModel: saved.fast_model ?? "", readersMayUseMain: saved.sharing.readers_may_use_main, smallJobs: saved.sharing.small_jobs, baseUrl: showsBaseUrl ? (saved.base_url ?? "") : "" }
    : draft;
  const field = <K extends keyof typeof draft>(key: K, restore: () => void) => ({ changed: isChanged(savedDraft, draft, key), onReset: restore });

  useSettingsDraft({
    changes: countChanges(savedDraft, draft),
    saving,
    error,
    onSave: () => save().catch(() => {}),
    onDiscard: () => {
      if (!saved) return;
      setProvider(saved.provider);
      setModel(saved.model);
      setFastModel(saved.fast_model ?? "");
      setSharing(saved.sharing);
      setBaseUrl(saved.base_url ?? "");
    },
  });

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Model</span>
      </h5>
      <SettingField id="ai-provider" label="Provider" {...field("provider", () => saved && setProvider(saved.provider))}>
        <Segmented label="Provider" value={provider} options={PROVIDERS} onChange={setProvider} color="var(--vio)" />
      </SettingField>
      <SettingField id="ai-model" label="Model for your work" labelFor="ai-model-input" help="The assistant, the editor's Ask AI and reviews. Worth a stronger model than the one readers get." wide {...field("model", () => saved && setModel(saved.model))}>
        <input {...fieldProps("code")} id="ai-model-input" className="k-inp mono" value={model} placeholder={fastModel.trim() || undefined} onChange={(e) => setModel(e.target.value)} />
      </SettingField>
      <SettingField
        id="ai-fast-model"
        label="Model for readers"
        labelFor="ai-fast-model-input"
        help="Answers readers' questions. A lighter model of the same provider fits here. Fill in only one of the two and it does both jobs."
        wide
        {...field("fastModel", () => saved && setFastModel(saved.fast_model ?? ""))}
      >
        <input {...fieldProps("code")} id="ai-fast-model-input" className="k-inp mono" value={fastModel} placeholder={model.trim() || undefined} onChange={(e) => setFastModel(e.target.value)} />
      </SettingField>
      <SettingField
        id="ai-readers-fallback"
        label="If the readers' model is down"
        help="Also when it has used up its day. Your model costs more, and readers would use up its limit too."
        {...field("readersMayUseMain", () => saved && setSharing({ ...sharing, readers_may_use_main: saved.sharing.readers_may_use_main }))}
      >
        <Segmented
          label="If the readers' model is down"
          value={sharing.readers_may_use_main ? "main" : "wait"}
          options={READERS_FALLBACK}
          onChange={(choice) => setSharing({ ...sharing, readers_may_use_main: choice === "main" })}
          color="var(--vio)"
        />
      </SettingField>
      <SettingField
        id="ai-small-jobs"
        label="Your small jobs"
        help="Form edits, chat summaries, voice notes, glossary drafts and the assistant's double-check."
        {...field("smallJobs", () => saved && setSharing({ ...sharing, small_jobs: saved.sharing.small_jobs }))}
      >
        <Segmented label="Your small jobs" value={sharing.small_jobs} options={SMALL_JOBS} onChange={(small_jobs) => setSharing({ ...sharing, small_jobs })} color="var(--vio)" />
      </SettingField>
      {showsBaseUrl && (
        <SettingField id="ai-base" label="Base URL" labelFor="ai-base-input" wide {...field("baseUrl", () => saved && setBaseUrl(saved.base_url ?? ""))}>
          <input {...fieldProps("url")}
            id="ai-base-input"
            className="k-inp mono"
            value={baseUrl}
            placeholder="https://your-server/v1"
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </SettingField>
      )}
      {saved && <SecretField id="ai-key" label="API key" masked={saved.api_key_masked} placeholder="sk-…" onSave={(key) => save(key)} />}
      {saved?.api_key_masked && <ConnectionTest key={JSON.stringify(saved)} onCall={onCall} />}
    </section>
  );
}

/** Starts again from "Not tested" whenever the saved settings change, because the last result described the old ones. */
function ConnectionTest({ onCall }: { onCall: () => void }) {
  const run = useCallback(async () => {
    try {
      return (await adminTestAi()).latency_ms;
    } finally {
      onCall();
      void refreshAiGate();
    }
  }, [onCall]);
  const [state, start] = useTestAction(run, testFailureReason);
  return (
    <SettingField id="ai-test" label="Connection" help="Asks the saved model one short question. The Ask AI controls switched on below work once it passes.">
      <TestAction state={state} onTest={start} label="Test connection" />
    </SettingField>
  );
}

function EmbeddingsPanel({ onCall }: { onCall: () => void }) {
  const [saved, setSaved] = useState<EmbeddingSettingsView | null>(null);
  const [provider, setProvider] = useState<EmbeddingProviderKind>("voyage");
  const [model, setModel] = useState("");
  const [status, setStatus] = useState<IndexStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reindexError, setReindexError] = useState<string | null>(null);
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const view = await adminGetEmbeddingSettings();
    setSaved(view);
    setProvider(view.provider);
    setModel(view.model);
  }, []);

  // While a reindex runs, follow it; stop once it's done.
  const follow = useCallback(async () => {
    const next = await adminIndexStatus().catch(() => null);
    if (!next) return;
    setStatus(next);
    if (poll.current) clearTimeout(poll.current);
    if (next.reindex.running) poll.current = setTimeout(() => void follow(), 1500);
    else onCall();
  }, [onCall]);

  useEffect(() => {
    void load();
    void follow();
    return () => {
      if (poll.current) clearTimeout(poll.current);
    };
  }, [load, follow]);

  async function save(apiKey?: string) {
    setSaving(true);
    setError(null);
    try {
      await adminPutEmbeddingSettings({ provider, model, ...(apiKey !== undefined ? { api_key: apiKey } : {}) });
      await load();
    } catch {
      setError("check the model");
      throw new Error("save failed");
    } finally {
      setSaving(false);
    }
  }

  async function reindex(changedOnly: boolean) {
    setReindexError(null);
    try {
      await adminReindex(changedOnly);
    } catch {
      setReindexError("Couldn't start.");
    }
    void follow();
  }

  const draft = { provider, model };
  const savedDraft = saved ? { provider: saved.provider, model: saved.model } : draft;
  useSettingsDraft({
    changes: countChanges(savedDraft, draft),
    saving,
    error,
    onSave: () => save().catch(() => {}),
    onDiscard: () => {
      setProvider(savedDraft.provider);
      setModel(savedDraft.model);
    },
  });

  const run = status?.reindex;
  const showRun = run && (run.running || run.total > 0);
  const percent = run && run.total > 0 ? Math.round((run.done / run.total) * 100) : 0;
  const runLabel = run?.running
    ? `${run.pausing ? "Pausing" : "Reindexing"} · ${run.done} of ${run.total} pages`
    : run && run.done < run.total
      ? `Paused · ${run.done} of ${run.total} pages`
      : `Reindexed · ${run?.total ?? 0} pages${run?.failed ? `, ${run.failed} failed` : ""}`;

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Embeddings</span>
        <span className="set-sub">{status ? `${status.pages.toLocaleString()} pages · ${status.passages.toLocaleString()} passages` : ""}</span>
      </h5>
      <SettingField
        id="embed-provider"
        label="Provider"
        changed={isChanged(savedDraft, draft, "provider")}
        onReset={() => {
          setProvider(savedDraft.provider);
          setModel(savedDraft.model);
        }}
      >
        <Segmented
          label="Embedding provider"
          value={provider}
          options={EMBEDDING_PROVIDERS}
          onChange={(next) => {
            setProvider(next);
            // Keep what the owner typed only while the provider is the saved one.
            setModel(saved && next === saved.provider ? saved.model : EMBEDDING_DEFAULTS[next].model);
          }}
          color="var(--vio)"
        />
      </SettingField>
      <SettingField
        id="embed-model"
        label="Model"
        labelFor="embed-model-input"
        wide
        changed={isChanged(savedDraft, draft, "model")}
        onReset={() => setModel(savedDraft.model)}
      >
        <input {...fieldProps("code")} id="embed-model-input" className="k-inp mono" value={model} onChange={(e) => setModel(e.target.value)} />
      </SettingField>
      {saved && (
        <SecretField
          id="embed-key"
          label="API key"
          masked={saved.api_key_masked}
          placeholder={EMBEDDING_DEFAULTS[provider].keyHint}
          help={
            provider === "gemini"
              ? "With no key here, this uses the chat model's key above when both are from this provider, or the one set on the server. A free key is limited per minute, so a full reindex pauses and carries on."
              : undefined
          }
          onSave={(key) => save(key)}
        />
      )}
      {showRun && (
        <Meter label={runLabel} value={`${percent}%`} fraction={percent / 100} color="var(--vio)" />
      )}
      <SettingField id="embed-reindex" label="Reindex" help="Embeds every page again, or only the pages that changed." error={reindexError}>
        {run?.running ? (
          <button className="set-btn" type="button" disabled={run.pausing} onClick={() => void adminPauseReindex().then(() => follow())}>
            Pause
          </button>
        ) : (
          <button className="set-btn" type="button" onClick={() => void reindex(false)}>
            Reindex everything
          </button>
        )}
        <button className="set-btn" type="button" disabled={run?.running} onClick={() => void reindex(true)}>
          Reindex changed only
        </button>
      </SettingField>
    </section>
  );
}

/** What the assistant's research and "Suggest more" may search: the public indexes always, the whole web once a provider and its key are saved (the key never comes back), and only the sites the two lists leave. */
function ReferenceSearchPanel() {
  const [saved, setSaved] = useState<ReferenceSearchView | null>(null);
  const [provider, setProvider] = useState<ReferenceSearchProvider>("off");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const view = await adminGetReferenceSearch();
    setSaved(view);
    setProvider(view.provider);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(next: ReferenceSearchProvider, apiKey?: string) {
    setError(null);
    try {
      await adminPutReferenceSearch({ provider: next, ...(apiKey !== undefined ? { api_key: apiKey } : {}) });
      await load();
    } catch {
      setError("Couldn't save. A provider needs its key.");
      throw new Error("save failed");
    }
  }

  function choose(next: ReferenceSearchProvider) {
    setProvider(next);
    // Without a stored key a provider cannot be switched on yet: the key field below saves both.
    if (next === "off" || saved?.api_key_masked) void save(next).catch(() => {});
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Web search</span>
        <span className="set-sub">{saved?.provider && saved.provider !== "off" ? "Whole web" : "Free sources"}</span>
      </h5>
      <SettingField
        id="ref-search-provider"
        label="Provider"
        help="Your assistant's research and Suggest more look through papers, RFCs, MDN, docs.rs, Wikipedia and Hacker News without a key. A provider lets them search the whole web. Tavily has 1,000 free searches a month and asks for no card; Brave gives $5 of free credit a month."
        error={error}
      >
        <Segmented label="Search provider" value={provider} options={SEARCH_PROVIDERS} onChange={choose} color="var(--vio)" />
      </SettingField>
      {saved && provider !== "off" && (
        <SecretField
          id="ref-search-key"
          label="API key"
          masked={saved.api_key_masked}
          placeholder={provider === "brave" ? "BSA…" : "tvly-…"}
          onSave={(key) => save(provider, key)}
        />
      )}
      {saved && (
        <>
          <SitesField
            id="ref-search-only"
            label="Only these sites"
            help="Leave it empty for all of them. With names here, its research opens nothing else, their subdomains included."
            saved={saved.allowed_sites}
            onSave={(allowed_sites) => adminPutReferenceSearch({ allowed_sites }).then(load)}
          />
          <SitesField
            id="ref-search-skipped"
            label="Sites to skip"
            help="Never searched or opened, their subdomains included. Separate them with commas."
            saved={saved.skipped_sites}
            onSave={(skipped_sites) => adminPutReferenceSearch({ skipped_sites }).then(load)}
          />
        </>
      )}
    </section>
  );
}

/** A list of sites by name, saved when the owner leaves the field. */
function SitesField({ id, label, help, saved, onSave }: { id: string; label: string; help: string; saved: string[]; onSave: (sites: string[]) => Promise<void> }) {
  const [text, setText] = useState(saved.join(", "));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setText(saved.join(", ")), [saved]);

  async function save() {
    const next = text.split(/[\s,]+/).filter(Boolean);
    if (next.join() === saved.join()) return;
    setError(null);
    try {
      await onSave(next);
    } catch {
      setError("Couldn't save. Write each site as a name, such as example.com.");
    }
  }

  return (
    <SettingField id={id} label={label} labelFor={`${id}-input`} help={help} error={error}>
      <input
        id={`${id}-input`}
        {...fieldProps("code")}
        className={`k-inp${error ? " err" : ""}`}
        placeholder="example.com, another.org"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => void save()}
        onKeyDown={(e) => e.key === "Enter" && void save()}
      />
    </SettingField>
  );
}

function useFeatureSaver(onChange: (next: AiFeaturesView) => void) {
  const [error, setError] = useState<string | null>(null);
  const save = useCallback(
    async (next: AiFeaturesView) => {
      onChange(next);
      setError(null);
      try {
        await adminPutAiFeatures(next);
        void refreshAssistantOn();
      } catch {
        setError("not saved");
      }
    },
    [onChange],
  );
  return { save, error };
}

/** The places the owner meets AI, or the ones readers do (`readers`). */
function FeaturesPanel({ title, readers, features, onChange }: { title: string; readers: boolean; features: AiFeaturesView; onChange: (next: AiFeaturesView) => void }) {
  const { save, error } = useFeatureSaver(onChange);
  const set = (feature: AiFeature, on: boolean) =>
    void save({ ...features, features: features.features.map((f) => (f.feature === feature ? { ...f, on } : f)) });
  const isHere = (f: { feature: AiFeature }) => FEATURE_COPY[f.feature].readersSee === readers;
  const here = features.features.filter(isHere);
  const anyOn = here.some((f) => f.on);

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>{title}</span>
        {error ? (
          <span className="k-pill c" style={{ "--c": "var(--bad)" } as CSSProperties}>{error}</span>
        ) : (
          <button
            type="button"
            onClick={() => void save({ ...features, features: features.features.map((f) => (isHere(f) ? { ...f, on: !anyOn } : f)) })}
          >
            {anyOn ? "all off" : "all on"}
          </button>
        )}
      </h5>
      {here.map(({ feature, on }) => {
        const copy = FEATURE_COPY[feature];
        return [
          <SettingField
            key={feature}
            id={`ai-feature-${feature}`}
            label={copy.title}
            help={
              <>
                {copy.detail}
                <span className="set-where">
                  <span className="k-pill">{copy.where}</span>
                </span>
              </>
            }
          >
            <Switch on={on} label={copy.title} onChange={(next) => set(feature, next)} />
          </SettingField>,
          feature === "glossary" && on && (
            <SettingField key="glossary-weekly" id="ai-glossary-weekly" label="Glossary suggestions once a week" help="Read changed pages on Mondays in one go, instead of after each save.">
              <Switch on={features.glossary_weekly} label="Look for glossary terms once a week" onChange={(weekly) => void save({ ...features, glossary_weekly: weekly })} />
            </SettingField>
          ),
        ];
      })}
    </section>
  );
}

function BudgetPanel({ features, spent, onChange }: { features: AiFeaturesView; /** Dollars since the month began. */ spent: number; onChange: (next: AiFeaturesView) => void }) {
  const { save, error } = useFeatureSaver(onChange);
  const [cap, setCap] = useState(String(features.monthly_cap_cents / 100));
  const capCents = Math.round(Number(cap) * 100);
  const savedCap = features.monthly_cap_cents / 100;
  const usedPercent = savedCap > 0 ? Math.min(100, Math.round((spent / savedCap) * 100)) : 100;
  const capValid = cap.trim() !== "" && Number.isFinite(capCents) && capCents >= 0 && capCents <= 100_000;

  function commitCap() {
    if (capValid && capCents !== features.monthly_cap_cents) void save({ ...features, monthly_cap_cents: capCents });
  }

  const [searches, setSearches] = useState(String(features.reference_searches_per_day));
  const searchLimit = parseWholeIn(searches, 1, MAX_REFERENCE_SEARCHES_PER_DAY);
  function commitSearches() {
    if (searchLimit !== null && searchLimit !== features.reference_searches_per_day) void save({ ...features, reference_searches_per_day: searchLimit });
  }

  const [webSearches, setWebSearches] = useState(String(features.web_searches_per_day));
  const webLimit = parseWholeIn(webSearches, 1, MAX_WEB_SEARCHES_PER_DAY);
  function commitWebSearches() {
    if (webLimit !== null && webLimit !== features.web_searches_per_day) void save({ ...features, web_searches_per_day: webLimit });
  }

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Budget and privacy</span>
        {error && <span className="k-pill c" style={{ "--c": "var(--bad)" } as CSSProperties}>{error}</span>}
      </h5>
      <Meter label={`${formatCost(spent)} of ${formatCost(savedCap)} this month`} value={`${usedPercent}%`} fraction={usedPercent / 100} color="var(--vio)" />
      <p className="set-note">
        What used it, and every request, is in <Link href="/admin/analytics/ai">Analytics → AI</Link>.
      </p>
      <SettingField
        id="ai-cap"
        label="Monthly cap"
        labelFor="ai-cap-input"
        help="AI pauses at the cap; the site keeps working."
        error={capValid ? null : "Enter an amount from $0 to $1,000."}
      >
        <div className="k-inpw set-short">
          <span className="pre">$</span>
          <input {...fieldProps("decimal")}
            id="ai-cap-input"
            className={`k-inp mono${capValid ? "" : " err"}`}
            style={{ "--pl": "26px" } as CSSProperties}
            value={cap}
            onChange={(e) => setCap(e.target.value)}
            onBlur={commitCap}
            onKeyDown={(e) => e.key === "Enter" && commitCap()}
          />
        </div>
      </SettingField>
      <SettingField
        id="ai-reference-searches"
        label="Reference searches per day"
        labelFor="ai-reference-searches-input"
        help="Suggest more asks outside indexes and opens each result. It stops here and says so; the line on why a result fits spends from the monthly cap."
        error={searchLimit === null ? `Enter a whole number from 1 to ${MAX_REFERENCE_SEARCHES_PER_DAY}.` : null}
      >
        <input
          id="ai-reference-searches-input"
          {...fieldProps("number")}
          className={`k-inp mono num${searchLimit === null ? " err" : ""}`}
          value={searches}
          onChange={(e) => setSearches(e.target.value)}
          onBlur={commitSearches}
          onKeyDown={(e) => e.key === "Enter" && commitSearches()}
        />
      </SettingField>
      <SettingField
        id="ai-web-searches"
        label="Web searches per day"
        labelFor="ai-web-searches-input"
        help="A quick look uses up to 2, a thorough one up to 6. Research stops here and says so; what the model reads spends from the monthly cap."
        error={webLimit === null ? `Enter a whole number from 1 to ${MAX_WEB_SEARCHES_PER_DAY}.` : null}
      >
        <input
          id="ai-web-searches-input"
          {...fieldProps("number")}
          className={`k-inp mono num${webLimit === null ? " err" : ""}`}
          value={webSearches}
          onChange={(e) => setWebSearches(e.target.value)}
          onBlur={commitWebSearches}
          onKeyDown={(e) => e.key === "Enter" && commitWebSearches()}
        />
      </SettingField>
      <SettingField id="ai-selection-only" label="Drafts" help="Send only the selected block, not the whole draft.">
        <Switch on={features.selection_only} label="Send only the selected block, not the whole draft" onChange={(on) => void save({ ...features, selection_only: on })} />
      </SettingField>
      {features.selection_only && (
        <SettingField id="ai-section-with-block" label="Figures and code" help="Send the section around a figure or a code block when you ask about it. What a figure should show is in that text.">
          <Switch on={features.section_with_block} label="Send the section around a figure or a code block" onChange={(on) => void save({ ...features, section_with_block: on })} />
        </SettingField>
      )}
    </section>
  );
}
