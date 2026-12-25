"use client";

import { areaProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  acceptImage,
  adminGetImageSettings,
  affordable,
  altFromPrompt,
  buildPrompt,
  centsWords,
  gate,
  generateImages,
  pictureSrc,
  pictureSubject,
  sizeLabel,
  STYLE_RULES,
  type Generated,
  type ImageKind,
  type ImageSettings,
} from "../../lib/admin/images";
import { failureReason } from "../../lib/admin/client";
import { blockRangeAt } from "../../lib/editor/composeTargets";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import { runAction } from "../../lib/actions/registry";
import { Working } from "../admin/assistant/Progress";
import ErrorNote from "../ui/ErrorNote";

const KINDS: { id: ImageKind; label: string }[] = [
  { id: "header", label: "Header" },
  { id: "inline", label: "Inline" },
];

/**
 * Pictures (board A5, N15). Vector options come first and cost nothing; a raster picture is only made when asked, and
 * always with the prompt, the rules, the price and today's count in view. Nothing reaches the post until "Use option".
 */
export function ImagesCard({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const { editor, fields } = session;
  const [settings, setSettings] = useState<ImageSettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [kind, setKind] = useState<ImageKind>("header");
  const [count, setCount] = useState(2);
  const [ruleIds, setRuleIds] = useState<string[]>(STYLE_RULES.map((rule) => rule.id));
  const [prompt, setPrompt] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [made, setMade] = useState<Generated | null>(null);
  const [picked, setPicked] = useState(0);
  const [busy, setBusy] = useState<"making" | "filing" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminGetImageSettings().then(setSettings, () => setLoadFailed(true));
  }, []);

  const source = useMemo(() => {
    if (!editor) return { selection: "", paragraph: "" };
    const { doc, selection } = editor.state;
    const block = blockRangeAt(doc, selection.from);
    return {
      selection: selection.empty ? "" : doc.textBetween(selection.from, selection.to, " "),
      paragraph: block ? doc.textBetween(block.from, block.to, " ") : "",
    };
  }, [editor]);
  const subject = pictureSubject({ ...source, title: fields.title, summary: fields.summary });
  const rules = STYLE_RULES.filter((rule) => ruleIds.includes(rule.id));
  const shownPrompt = prompt ?? buildPrompt(subject, rules);
  const state = settings ? gate(settings) : null;
  const room = settings ? affordable(settings, 3) : 0;

  const drawAsSvg = () => {
    if (!editor) return;
    const block = blockRangeAt(editor.state.doc, editor.state.selection.from);
    const text = block ? editor.state.doc.textBetween(block.from, block.to, "\n").trim() : "";
    if (!block || !text) {
      session.notify({ icon: "pointer", tone: "var(--warn)", text: "Put the caret in the paragraph", detail: "Draw it as SVG reads the paragraph under it" });
      return;
    }
    session.openResult({ kind: "diagram-spec", source: text, after: block.to });
  };

  const toggle = (id: string) => {
    setRuleIds((now) => (now.includes(id) ? now.filter((other) => other !== id) : [...now, id]));
    setPrompt(null);
  };

  const make = async () => {
    if (!settings || !shownPrompt.trim()) return;
    setBusy("making");
    setError(null);
    try {
      const result = await generateImages(shownPrompt, kind, Math.min(count, room));
      setMade(result);
      setPicked(0);
      setSettings({ ...settings, used_today: result.used });
    } catch (failure) {
      setError(failureReason(failure, "The picture could not be made."));
    } finally {
      setBusy(null);
    }
  };

  const use = async () => {
    const picture = made?.options[picked];
    if (!made || !picture) return;
    setBusy("filing");
    setError(null);
    try {
      const url = await acceptImage(picture, made.prompt);
      const alt = altFromPrompt(made.prompt);
      if (kind === "header") {
        runAction("editor.setFields", { fields: { coverImage: url, coverAlt: alt } });
        session.notify({ icon: "check", tone: "var(--grn)", text: "Cover set", detail: "the picture is in the media library, labelled generated" });
      } else if (editor) {
        const block = blockRangeAt(editor.state.doc, editor.state.selection.to);
        runAction("editor.putIn", { from: block ? block.to : editor.state.selection.to, content: [{ type: "paragraph", content: [{ type: "image", attrs: { src: url, alt } }] }] });
      }
      onClose();
    } catch {
      setError("The picture could not be filed in the media library. Nothing was changed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="ag-cardx" role="group" aria-label="Pictures" data-tile="images">
      <ResultHead title="✦ Pictures" line={busy ? "making" : made ? "pick one to use" : "nothing made yet"}>
        {settings && state?.state !== "off" && <span className="cap">Today {settings.used_today} of {settings.daily_cap}</span>}
      </ResultHead>

      <div className="ab-card" style={{ background: "var(--inset)" }}>
        <span className="ab-k">Vector first, free</span>
        <div className="ab-row" style={{ flexWrap: "wrap" }}>
          <button type="button" className="ab-btn sm" disabled={!session.aiModel} onClick={drawAsSvg}>Draw it as SVG</button>
          <button type="button" className="ab-btn sm ghost" onClick={() => void runAction("editor.openPanel", { panel: "document" })}>Pick from the covers</button>
          <span className="ab-m r">no key, no cost</span>
        </div>
      </div>

      {loadFailed && <ErrorNote>Couldn&rsquo;t read the image settings.</ErrorNote>}
      {state?.state === "off" && (
        <div className="ab-card">
          <b>Image generation is off</b>
          <p>Only the vector options show. Switch it on in Settings → AI → Models to make a raster picture.</p>
          <Link className="ab-btn sm" href="/admin/settings/ai#set-images-on">Open settings</Link>
        </div>
      )}
      {state?.state === "no-key" && (
        <div className="ab-card">
          <b>No image key yet</b>
          <p>Add one in Settings → AI → Models.</p>
          <Link className="ab-btn sm" href="/admin/settings/ai#set-images-on">Open settings</Link>
        </div>
      )}
      {state?.state === "limit" && !made && (
        <div className="ab-card w">
          <b>Today&rsquo;s limit is used</b>
          <p>{state.used} of {state.cap}. The vector options stay open.</p>
        </div>
      )}

      {settings && (state?.state === "ready" || made) && (
        <>
          <span className="ab-k">Or a raster picture · uses your image key</span>
          <div className="ab-row" style={{ flexWrap: "wrap" }}>
            <div className="k-seg" role="radiogroup" aria-label="What the picture is for">
              {KINDS.map((option) => (
                <button key={option.id} type="button" role="radio" aria-checked={option.id === kind} className={option.id === kind ? "on" : ""} onClick={() => setKind(option.id)}>
                  {option.label}
                </button>
              ))}
            </div>
            <div className="k-seg" role="radiogroup" aria-label="How many options">
              {[1, 2, 3].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={Math.min(count, room) === n} className={Math.min(count, room) === n ? "on" : ""} disabled={n > room} onClick={() => setCount(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>

          {made && (
            <div className="ab-g ab-g3" style={{ gap: 10 }} role="radiogroup" aria-label="Options">
              {made.options.map((picture, index) => (
                <button key={index} type="button" role="radio" aria-checked={index === picked} className={`ab-card${index === picked ? " on" : ""}`} style={{ padding: 8, textAlign: "left" }} onClick={() => setPicked(index)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-picture-slot src={pictureSrc(picture)} alt={`Option ${index + 1}`} style={{ width: "100%", aspectRatio: kind === "header" ? "3 / 2" : "1 / 1", objectFit: "cover", borderRadius: 8 }} />
                  <span className="ab-m">Option {index + 1} · {sizeLabel(kind)}</span>
                </button>
              ))}
            </div>
          )}

          <div className="ab-card">
            <div className="ab-row">
              <span className="ab-k">Prompt used</span>
              <button type="button" className="ab-btn ghost sm r" onClick={() => setEditing((now) => !now)}>{editing ? "Done" : "Edit prompt"}</button>
            </div>
            {editing ? (
              <textarea {...areaProps("text")} className="k-inp" style={{ minHeight: 120 }} aria-label="Prompt" value={shownPrompt} onChange={(event) => setPrompt(event.target.value)} />
            ) : (
              <p style={{ color: "var(--fg)" }}>{made && !prompt ? made.prompt : shownPrompt || "Select a paragraph, or give the post a title, to say what the picture shows."}</p>
            )}
            <div className="ab-chips" role="group" aria-label="Style rules">
              {STYLE_RULES.map((rule) => (
                <button key={rule.id} type="button" aria-pressed={ruleIds.includes(rule.id)} className={`ab-chip${ruleIds.includes(rule.id) ? " a" : ""}`} onClick={() => toggle(rule.id)}>
                  {rule.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ab-row" style={{ flexWrap: "wrap" }}>
            <span className="ab-chip w">Costs about {centsWords(settings.cost_cents_each)} each</span>
            <span className="ab-chip">Today {settings.used_today} of {settings.daily_cap}</span>
          </div>
          <p className="sub">Your draft&rsquo;s text goes to the image provider, after the secret scrubber. Using a picture files it in the media library with the prompt and a &ldquo;generated&rdquo; label; nothing is published.</p>
        </>
      )}

      {busy !== null && <Working label={busy === "making" ? "Making the picture" : "Filing it in the media library"} />}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="k-ai-acts">
        {(state?.state === "ready" || made) && (
          <>
            {made && (
              <button type="button" className="go" disabled={busy !== null} onClick={() => void use()}>
                {busy === "filing" ? "Filing…" : `Use option ${picked + 1}`}
              </button>
            )}
            <button type="button" className={made ? "" : "go"} disabled={busy !== null || !shownPrompt.trim() || room === 0} onClick={() => void make()}>
              {busy === "making" ? "Making…" : made ? "Another try" : `Generate ${Math.min(count, room)}`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
