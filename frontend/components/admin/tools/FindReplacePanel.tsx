"use client";

import { useState, type FormEvent } from "react";
import { Checkbox } from "@/components/ui/Checkbox";
import { Switch } from "@/components/ui/Switch";
import { adminFindInWriting, adminReplaceInWriting, foundInWords, leftAlone, showChanged, ticked, tickedInWords, type Found, type Hit, type Search } from "@/lib/admin/editMany";
import { failureReason } from "@/lib/admin/client";
import { fieldProps } from "@/lib/fieldKinds";
import { showToast } from "@/lib/toast";

type Asked = Search & { drafts: boolean };
const SWITCHES: { key: "match_capitals" | "whole_words" | "inside_code" | "drafts"; label: string }[] = [
  { key: "match_capitals", label: "Match capitals" },
  { key: "whole_words", label: "Whole words only" },
  { key: "inside_code", label: "Look inside code too" },
  { key: "drafts", label: "Drafts as well as live posts" },
];
const FIRST: Asked = { find: "", match_capitals: false, whole_words: true, inside_code: false, drafts: true };

const sameSearch = (a: Asked, b: Asked) => a.find === b.find && SWITCHES.every(({ key }) => a[key] === b[key]);

/**
 * Author tools → Find and replace (docs/redesign `AdminTools`, section 7): every place a word is written, each in its
 * sentence and ticked. Only ticked places change, and one Undo puts every document back.
 */
export default function FindReplacePanel() {
  const [asked, setAsked] = useState(FIRST);
  const [replacement, setReplacement] = useState("");
  // The hits belong to the search that found them: after an edit to it they are hidden until Find is pressed again.
  const [result, setResult] = useState<{ asked: Asked; found: Found } | null>(null);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<"finding" | "replacing" | null>(null);
  const found = result && sameSearch(result.asked, asked) ? result.found : null;
  const left = found ? leftAlone(found, unticked, replacement) : unticked;

  const look = async (search: Asked) => {
    const { drafts, ...words } = search;
    setResult({ asked: search, found: await adminFindInWriting(words, drafts) });
    setUnticked(new Set());
  };

  const find = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("finding");
    try {
      await look(asked);
    } catch (error) {
      showToast({ tone: "error", text: "The search did not run", detail: failureReason(error, "Try again.") });
    } finally {
      setBusy(null);
    }
  };

  const replace = async () => {
    if (!found) return;
    setBusy("replacing");
    try {
      const { drafts: _, ...words } = asked;
      const { changed, skipped } = await adminReplaceInWriting(
        words,
        replacement,
        ticked(found, left).map(({ slug, version, picked }) => ({ slug, version, hits: picked })),
      );
      const passed = skipped.map((one) => `${one.title}: ${one.reason}`).join("\n");
      const again = () => void look(asked).catch(() => setResult(null));
      if (changed.length > 0) showChanged(`Replaced in ${changed.length} ${changed.length === 1 ? "document" : "documents"}`, changed, again, passed && `Left alone. ${passed}`);
      else showToast({ text: "Nothing was replaced", detail: passed });
      again();
    } catch (error) {
      showToast({ tone: "error", text: "Nothing was replaced", detail: failureReason(error, "Try again.") });
    } finally {
      setBusy(null);
    }
  };

  const tick = (place: string, on: boolean) =>
    setUnticked((was) => {
      const now = new Set(was);
      if (on) now.delete(place);
      else now.add(place);
      return now;
    });

  const on = found ? ticked(found, left).reduce((sum, document) => sum + document.picked.length, 0) : 0;
  return (
    <section id="find-and-replace" className="ad-13 ad-find" aria-label="Find and replace">
      <div className="ly-pn">
        <h5 className="ly-pnh">
          <span>Find and replace</span>
        </h5>
        <form onSubmit={(event) => void find(event)}>
          <div className="k-fld">
            <label htmlFor="fr-find">Find</label>
            <input {...fieldProps("code")} id="fr-find" className="k-inp" value={asked.find} onChange={(event) => setAsked({ ...asked, find: event.target.value })} />
          </div>
          <div className="k-fld">
            <label htmlFor="fr-with">Replace with</label>
            <input {...fieldProps("code")} id="fr-with" className="k-inp" value={replacement} onChange={(event) => setReplacement(event.target.value)} />
          </div>
          {SWITCHES.map(({ key, label }) => (
            <Switch key={key} on={asked[key]} onChange={(value) => setAsked({ ...asked, [key]: value })}>
              {label}
            </Switch>
          ))}
          <button className="k-btn xs" type="submit" disabled={busy !== null || asked.find.trim() === ""}>
            {busy === "finding" ? "Looking…" : "Find"}
          </button>
        </form>
      </div>
      <div className="ly-pn">
        <h5 className="ly-pnh">
          <span>Hits</span>
          {found && <span className="ax-leg">{foundInWords(found)}</span>}
        </h5>
        {!found && <p className="k-help">Every place it is written shows here, in its sentence. Nothing changes until you press Replace.</p>}
        {found && found.documents.length === 0 && <p className="k-help">“{asked.find}” is not written anywhere{asked.drafts ? "" : " in what is live"}.</p>}
        {found && found.documents.length > 0 && (
          <>
            <div className="ad-hits">
              {found.documents.map((document) => (
                <div key={document.slug}>
                  <div className="ad-hh">
                    <b>{document.title || document.slug}</b>
                    <span>
                      {document.status === "published" ? "live" : document.status} · {document.hits.length} {document.hits.length === 1 ? "hit" : "hits"}
                    </span>
                  </div>
                  {document.hits.map((hit, index) => {
                    const place = `${document.slug}:${index}`;
                    return (
                      <Checkbox key={place} className="ad-hit" checked={!left.has(place)} disabled={hit.found === replacement} onChange={(value) => tick(place, value)}>
                        <Sentence hit={hit} replacement={left.has(place) ? null : replacement} />
                      </Checkbox>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="ad-sum">
              <span>{tickedInWords(found, left)}</span>
              <button className="k-btn xs go" type="button" disabled={busy !== null || on === 0} onClick={() => void replace()}>
                {busy === "replacing" ? "Replacing…" : replacement ? `Replace ${on}` : `Remove ${on}`}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/** A hit where it stands; the replacement shows beside it while the place is ticked (`null` when it stays as it is). */
function Sentence({ hit, replacement }: { hit: Hit; replacement: string | null }) {
  return (
    <span>
      {hit.part !== "text" && <b>{hit.part === "title" ? "Title: " : "Summary: "}</b>}
      {hit.before}
      {replacement === null ? <b>{hit.found}</b> : <del>{hit.found}</del>}
      {replacement && (
        <>
          {" "}
          <ins>{replacement}</ins>
        </>
      )}
      {hit.after}
    </span>
  );
}
