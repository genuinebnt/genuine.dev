"use client";

import { useCallback, useState } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import { Select } from "@/components/ui/Select";
import { AI_PROVIDERS, aiConnected, listProblem, modelRows, pickOf, pickProblem, pickValue, savedPicks, typedRows, type ModelPick } from "@/lib/admin/aiModels";
import { testFailureReason } from "@/lib/admin/aiSettings";
import { adminGetAiSettings, adminOfferedModels, adminPutAiSettings, adminTestAi, type AiProviderKind, type AiSettingsView, type ModelSharing, type OfferedModels, type Thinking } from "@/lib/admin/client";
import { countChanges, isChanged } from "@/lib/admin/settingsDraft";
import { refreshAiGate } from "@/lib/ai/useAiGate";
import { failureWords } from "@/lib/failureWords";
import Segmented from "../../ui/Segmented";
import JobScores from "./JobScores";
import SettingField from "./SettingField";
import TestAction, { useTestAction } from "./TestAction";
import { SecretField } from "./controls";
import { useSettingsDraft, useSettingsRead } from "./draft";
import ErrorNote from "../../ui/ErrorNote";

const USUAL_SHARING: ModelSharing = { readers_may_use_main: false, small_jobs: "readers", own_work: "main" };

const READERS_FALLBACK: { value: "wait" | "main"; label: string }[] = [
  { value: "wait", label: "Ask to try later" },
  { value: "main", label: "Use your model" },
];

const SMALL_JOBS: { value: ModelSharing["small_jobs"]; label: string }[] = [
  { value: "readers", label: "Readers' model" },
  { value: "main", label: "Your model" },
];

const OWN_WORK: { value: ModelSharing["own_work"]; label: string }[] = [
  { value: "main", label: "Your model" },
  { value: "auto", label: "Auto" },
];

const THINKING: { value: Thinking; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "auto", label: "Auto" },
];

/** What a key of each provider looks like. */
const KEY_HINTS: Record<AiProviderKind, string> = { anthropic: "sk-ant-…", openai: "sk-…", gemini: "AIza…", openrouter: "sk-or-…", "openai-compatible": "sk-…" };

/** What a provider that is no maker of models is for. */
const KEY_HELP: Partial<Record<AiProviderKind, string>> = {
  openrouter: "One key for the models of many makers. The list below says what each of them can't do.",
  "openai-compatible": "Any other service with a compatible API, at the address below.",
};

/** The keys, one for each provider, and the models picked from what those keys offer. */
export function ChatModelsPanel({ onConnected, onCall }: { onConnected: (on: boolean) => void; onCall: () => void }) {
  const [saved, setSaved] = useState<AiSettingsView | null>(null);
  const [offered, setOffered] = useState<OfferedModels | null>(null);
  const [listing, setListing] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [main, setMain] = useState("");
  const [readers, setReaders] = useState("");
  const [sharing, setSharing] = useState<ModelSharing>(USUAL_SHARING);
  const [thinking, setThinking] = useState<Thinking>("normal");
  const [baseUrl, setBaseUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = useCallback((view: AiSettingsView) => {
    const picks = savedPicks(view);
    setMain(pickValue(picks.main));
    setReaders(pickValue(picks.readers));
    setSharing(view.sharing);
    setThinking(view.thinking);
    setBaseUrl(view.base_url ?? "");
  }, []);

  const list = useCallback(async () => {
    setListing(true);
    setListError(null);
    try {
      setOffered(await adminOfferedModels());
    } catch (err) {
      setListError(failureWords(err, "The models could not be listed."));
    } finally {
      setListing(false);
    }
  }, []);

  const load = useCallback(async () => {
    const view = await adminGetAiSettings();
    setSaved(view);
    show(view);
    onConnected(aiConnected(view));
    // The lists come from the providers, which may take seconds; the form is there without them.
    void list();
  }, [onConnected, show, list]);

  useSettingsRead(load);

  const mainPick = pickOf(main);
  const readersPick = pickOf(readers);

  async function save(keys: Partial<Record<AiProviderKind, string>> = {}) {
    setSaving(true);
    setError(null);
    try {
      await adminPutAiSettings({
        provider: mainPick?.provider ?? readersPick?.provider ?? "anthropic",
        model: mainPick?.model ?? "",
        fast_provider: readersPick?.provider ?? null,
        fast_model: readersPick?.model ?? null,
        sharing,
        thinking,
        base_url: baseUrl.trim() || null,
        api_keys: keys,
      });
      await load();
      void refreshAiGate();
    } catch (err) {
      setError(mainPick || readersPick ? "check the models" : "pick a model");
      throw err;
    } finally {
      setSaving(false);
    }
  }

  const draft = { main, readers, readersMayUseMain: sharing.readers_may_use_main, smallJobs: sharing.small_jobs, ownWork: sharing.own_work, thinking, baseUrl: baseUrl.trim() };
  const picks = saved && savedPicks(saved);
  const savedDraft =
    saved && picks
      ? { main: pickValue(picks.main), readers: pickValue(picks.readers), readersMayUseMain: saved.sharing.readers_may_use_main, smallJobs: saved.sharing.small_jobs, ownWork: saved.sharing.own_work, thinking: saved.thinking, baseUrl: saved.base_url ?? "" }
      : draft;
  const field = <K extends keyof typeof draft>(key: K, restore: () => void) => ({ changed: isChanged(savedDraft, draft, key), onReset: restore });

  useSettingsDraft({
    changes: countChanges(savedDraft, draft),
    saving,
    error,
    onSave: () => save().catch(() => {}),
    onDiscard: () => saved && show(saved),
  });

  const hasTwo = mainPick !== null && readersPick !== null && main !== readers;
  const keys = saved?.api_keys_masked ?? {};
  const hasKey = AI_PROVIDERS.some(({ value }) => keys[value]);
  const picker = (id: string, label: string, value: string, setValue: (value: string) => void, gone: boolean, other: ModelPick | null, sameAsOther: string) => ({
    error: hasKey ? pickProblem(pickOf(value), keys, gone, offered) : null,
    children: (
      <Select
        id={id}
        ariaLabel={label}
        mono
        value={value}
        disabled={!hasKey}
        placeholder={!hasKey ? "Add a key first" : listing ? "Loading the models…" : "Pick a model"}
        options={hasKey ? [...(other ? [{ value: "", label: sameAsOther }] : []), ...modelRows(offered, pickOf(value))] : []}
        creatable={hasKey && ((typed) => typedRows(keys, typed))}
        onChange={setValue}
      />
    ),
  });

  return (
    <>
      <section className="ly-pn set-pn" id="set-ai-key">
        <h5 className="ly-pnh">
          <span>Keys</span>
        </h5>
        <p className="set-note">Add a key from one provider or from several. You then pick models below from everything they offer.</p>
        {saved &&
          AI_PROVIDERS.map(({ value, label }) => (
            <SecretField
              key={value}
              id={`ai-key-${value}`}
              label={value === "openai-compatible" ? "Compatible server" : label}
              masked={keys[value] ?? null}
              placeholder={KEY_HINTS[value]}
              help={KEY_HELP[value]}
              problem={listProblem(offered, value)}
              onSave={(key) => save({ [value]: key })}
            />
          ))}
        <SettingField id="ai-base" label="Address of the compatible server" labelFor="ai-base-input" ownerOnly wide {...field("baseUrl", () => setBaseUrl(savedDraft.baseUrl))}>
          <input {...fieldProps("url")} id="ai-base-input" className="k-inp mono" value={baseUrl} placeholder="https://your-server/v1" onChange={(e) => setBaseUrl(e.target.value)} />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Models</span>
        </h5>
        <p className="set-note">The lists are read from your providers each time this page opens, so a new model is there as soon as it is out. If one you picked is retired, it says so here and on the admin home.</p>
        {listError && (
          <ErrorNote>
            {listError}{" "}
            <button type="button" className="set-btn" onClick={() => void list()}>
              Try again
            </button>
          </ErrorNote>
        )}
        <SettingField
          id="ai-model"
          label="Model for your work"
          labelFor="ai-model-input"
          help="The assistant, the editor's Ask AI and reviews. Worth a stronger model than the one readers get."
          wide
          {...field("main", () => setMain(savedDraft.main))}
          {...picker("ai-model-input", "Model for your work", main, setMain, Boolean(offered?.main_gone) && main === savedDraft.main, readersPick, "Same as for readers")}
        />
        <SettingField
          id="ai-thinking"
          label="Thinking"
          help="How hard your model thinks for the assistant. High makes fewer mistakes, at about twice the cost and time. Auto is High only while it works on a post."
          {...field("thinking", () => setThinking(savedDraft.thinking))}
        >
          <Segmented label="Thinking" value={thinking} options={THINKING} onChange={setThinking} color="var(--vio)" />
        </SettingField>
        <SettingField
          id="ai-fast-model"
          label="Model for readers"
          labelFor="ai-fast-model-input"
          help="Answers readers' questions. A lighter model fits here, from the same provider or another one. Pick only one of the two and it does both jobs."
          wide
          {...field("readers", () => setReaders(savedDraft.readers))}
          {...picker("ai-fast-model-input", "Model for readers", readers, setReaders, Boolean(offered?.readers_gone) && readers === savedDraft.readers, mainPick, "Same as for your work")}
        />
        <SettingField
          id="ai-readers-fallback"
          label="If the readers' model is down"
          help="Also when it has used up its day. Your model costs more, and readers would use up its limit too."
          {...field("readersMayUseMain", () => setSharing({ ...sharing, readers_may_use_main: savedDraft.readersMayUseMain }))}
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
          {...field("smallJobs", () => setSharing({ ...sharing, small_jobs: savedDraft.smallJobs }))}
        >
          <Segmented label="Your small jobs" value={sharing.small_jobs} options={SMALL_JOBS} onChange={(small_jobs) => setSharing({ ...sharing, small_jobs })} color="var(--vio)" />
        </SettingField>
        <SettingField
          id="ai-own-work"
          label="Who does your work"
          help={
            hasTwo
              ? "Auto starts on the readers' model when you ask about one item in the editor, or in the chat. Your model still writes articles and anything with code, and takes over when the other one gets stuck. Each answer says which one it is by."
              : "Auto shares your work between two models. Pick a separate model for readers first."
          }
          {...field("ownWork", () => setSharing({ ...sharing, own_work: savedDraft.ownWork }))}
        >
          <Segmented label="Who does your work" value={sharing.own_work} options={OWN_WORK} onChange={(own_work) => setSharing({ ...sharing, own_work })} color="var(--vio)" />
        </SettingField>
        {saved?.sharing.own_work === "auto" && hasTwo && <JobScores key={saved.fast_model} />}
        {saved && aiConnected(saved) && <ConnectionTest key={JSON.stringify(saved)} onCall={onCall} />}
      </section>
    </>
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
    <SettingField id="ai-test" label="Connection" help="Asks each saved model one short question. The Ask AI controls switched on below work once it passes.">
      <TestAction state={state} onTest={start} label="Test connection" />
    </SettingField>
  );
}
