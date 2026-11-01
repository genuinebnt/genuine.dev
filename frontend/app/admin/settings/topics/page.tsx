"use client";

import { useEffect, useState } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import { TOPIC_COVERS, fetchTopics, saveTopics, type Topic, type TopicCover } from "../../../../lib/topic";

function validKey(key: string): boolean {
  return /^[a-z][a-z0-9-]{0,39}$/.test(key);
}

function blankTopic(key: string): Topic {
  return { key, label: key.charAt(0).toUpperCase() + key.slice(1), color: "#00d4a4", description: "", cover: "sys", start_here: [] };
}

export default function TopicSettingsPage() {
  const [saved, setSaved] = useState<Topic[]>([]);
  const [draft, setDraft] = useState<Topic[]>([]);
  const [newKey, setNewKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    void fetchTopics().then((topics) => {
      setSaved(topics);
      setDraft(topics);
    });
  }, []);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  function change(key: string, patch: Partial<Topic>) {
    setDraft((prev) => prev.map((t) => (t.key === key ? { ...t, ...patch } : t)));
    setStatus(null);
  }

  function remove(key: string) {
    setDraft((prev) => prev.filter((t) => t.key !== key));
    setStatus(null);
  }

  function addTopic() {
    setError(null);
    const key = newKey.trim().toLowerCase();
    if (!validKey(key)) {
      setError("Topic key must be lowercase letters, numbers and hyphens.");
      return;
    }
    if (draft.some((t) => t.key === key)) {
      setError(`"${key}" already exists.`);
      return;
    }
    setDraft((prev) => [...prev, blankTopic(key)]);
    setNewKey("");
    setStatus(null);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await saveTopics(draft);
      setSaved(draft);
      setStatus("Saved.");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    setDraft(saved);
    setError(null);
    setStatus(null);
  }

  return (
    <AdminSettingsShell active="topics">
      <div className="ts-page-title">Topics</div>
      <div className="ts-page-sub">
        A post&rsquo;s topic names its subject. Its colour marks the post everywhere (lists, badges, filter
        chips) and, when a post page&rsquo;s accent is &ldquo;per-topic&rdquo;, the whole page while you read it.
        The cover is the animated motif its cards draw. Removing a topic keeps its posts; they fall back to a
        derived colour.
      </div>

      <div className="ts-sec-h">topics</div>
      <table className="ts-ov-table">
        <thead>
          <tr>
            <th>key</th>
            <th>label</th>
            <th>color</th>
            <th>cover</th>
            <th>description</th>
            <th>actions</th>
          </tr>
        </thead>
        <tbody>
          {draft.map((t) => (
            <tr key={t.key}>
              <td>
                <div className="ts-ot-page">{t.key}</div>
              </td>
              <td>
                <input
                  className="mf-input"
                  value={t.label}
                  maxLength={40}
                  onChange={(e) => change(t.key, { label: e.target.value })}
                />
              </td>
              <td>
                <label className="ts-build-color">
                  <input type="color" value={t.color} onChange={(e) => change(t.key, { color: e.target.value })} />
                  <span className="ts-build-hex">{t.color}</span>
                </label>
              </td>
              <td>
                <select
                  className="mf-input"
                  value={t.cover}
                  onChange={(e) => change(t.key, { cover: e.target.value as TopicCover })}
                >
                  {TOPIC_COVERS.map((cover) => (
                    <option key={cover} value={cover}>
                      {cover}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <input
                  className="mf-input"
                  value={t.description}
                  maxLength={280}
                  placeholder="What this topic covers"
                  onChange={(e) => change(t.key, { description: e.target.value })}
                />
              </td>
              <td>
                <button type="button" className="ts-tc-del" aria-label={`Remove ${t.key}`} onClick={() => remove(t.key)}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ts-sec-h">add a topic</div>
      <div className="ts-builder">
        <div className="ts-build-row">
          <label className="ts-build-field ts-build-name">
            <span>key</span>
            <input
              className="mf-input"
              placeholder="web-security"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
            />
          </label>
        </div>
        <div className="ts-build-actions">
          <button type="button" className="btn primary" onClick={addTopic}>
            add topic
          </button>
        </div>
        {error && <div className="media-error">{error}</div>}
      </div>

      <div className="ts-save-bar">
        <span className="ts-save-bar-txt">{status ?? (dirty ? "Unsaved changes" : "Saved.")}</span>
        <button type="button" className="ts-btn-lg ts-ghost" disabled={!dirty || busy} onClick={discard}>
          discard
        </button>
        <button type="button" className="ts-btn-lg ts-primary" disabled={!dirty || busy} onClick={() => void save()}>
          {busy ? "saving…" : "save topics"}
        </button>
      </div>
    </AdminSettingsShell>
  );
}
