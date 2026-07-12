"use client";

import { useEffect, useState } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import { fetchTopicColors, saveTopicColors, type TopicColor } from "../../../../lib/siteTheme";
import { TOPIC_COLORS, TOPIC_KEYS } from "../../../../lib/topic";

function validKey(key: string): boolean {
  return /^[a-z][a-z0-9-]{0,39}$/.test(key);
}

function validHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export default function TopicSettingsPage() {
  const [saved, setSaved] = useState<TopicColor[]>([]);
  const [draft, setDraft] = useState<TopicColor[]>([]);
  const [newKey, setNewKey] = useState("");
  const [newColor, setNewColor] = useState("#00d4a4");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    void fetchTopicColors().then((colors) => {
      setSaved(colors);
      setDraft(colors);
    });
  }, []);

  const overrideFor = (key: string) => draft.find((t) => t.key === key)?.color;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  function setOverride(key: string, color: string) {
    setDraft((prev) => {
      const next = prev.filter((t) => t.key !== key);
      next.push({ key, color });
      return next;
    });
    setStatus(null);
  }

  function resetOverride(key: string) {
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
    if (TOPIC_KEYS.includes(key as (typeof TOPIC_KEYS)[number]) || draft.some((t) => t.key === key)) {
      setError(`"${key}" already exists.`);
      return;
    }
    if (!validHex(newColor)) {
      setError("Color must be a #rrggbb value.");
      return;
    }
    setDraft((prev) => [...prev, { key, color: newColor }]);
    setNewKey("");
    setStatus(null);
  }

  function removeCustomTopic(key: string) {
    setDraft((prev) => prev.filter((t) => t.key !== key));
    setStatus(null);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await saveTopicColors(draft);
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

  const customTopics = draft.filter(
    (t) => !TOPIC_KEYS.includes(t.key as (typeof TOPIC_KEYS)[number]),
  );

  return (
    <AdminSettingsShell active="topics">
      <div className="ts-page-title">Topics</div>
      <div className="ts-page-sub">
        Each topic gets an accent color used for its badge everywhere (article lists, project
        rows, filter chips) and — when a post page&rsquo;s accent is set to &ldquo;per-topic&rdquo; (the default) —
        the whole page&rsquo;s accent while you&rsquo;re reading it. Override a curated default or add a new
        topic below.
      </div>

      <div className="ts-sec-h">curated topics</div>
      <table className="ts-ov-table">
        <thead>
          <tr>
            <th>topic</th>
            <th>color</th>
            <th>actions</th>
          </tr>
        </thead>
        <tbody>
          {TOPIC_KEYS.map((key) => {
            const defaultValue = TOPIC_COLORS[key];
            const override = overrideFor(key);
            const swatchColor = override ?? defaultValue;
            return (
              <tr key={key}>
                <td>
                  <div className="ts-ot-page">{key}</div>
                </td>
                <td>
                  <label className="ts-build-color">
                    <input
                      type="color"
                      value={swatchColor}
                      onChange={(e) => setOverride(key, e.target.value)}
                    />
                    <span className="ts-build-hex">{swatchColor}</span>
                  </label>
                </td>
                <td>
                  {override ? (
                    <button type="button" className="ts-btn" onClick={() => resetOverride(key)}>
                      reset
                    </button>
                  ) : (
                    <span className="ts-theme-pill def">↳ default</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {customTopics.length > 0 && (
        <>
          <div className="ts-sec-h">custom topics</div>
          <table className="ts-ov-table">
            <thead>
              <tr>
                <th>topic</th>
                <th>color</th>
                <th>actions</th>
              </tr>
            </thead>
            <tbody>
              {customTopics.map((t) => (
                <tr key={t.key}>
                  <td>
                    <div className="ts-ot-page">{t.key}</div>
                  </td>
                  <td>
                    <label className="ts-build-color">
                      <input
                        type="color"
                        value={t.color}
                        onChange={(e) => setOverride(t.key, e.target.value)}
                      />
                      <span className="ts-build-hex">{t.color}</span>
                    </label>
                  </td>
                  <td>
                    <button type="button" className="ts-tc-del" onClick={() => removeCustomTopic(t.key)}>
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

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
          <label className="ts-build-field">
            <span>color</span>
            <span className="ts-build-color">
              <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} />
              <span className="ts-build-hex">{newColor}</span>
            </span>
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
