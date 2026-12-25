"use client";

import { useEffect, useMemo, useState } from "react";
import { adminGet, adminSetCover, failureReason } from "../../../../lib/admin/client";
import type { EditDoc } from "../../../../lib/admin/types";
import { keepTaken, nameOf, offeredCovers, takenOn, type TakenCover } from "../../../../lib/cover/offer";
import { parseCoverSpec, type CoverSpec } from "../../../../lib/cover/spec";
import { deriveTopic, fetchTopics, topicColor, type Topic } from "../../../../lib/topic";
import { CoverArt } from "../../../cover/CoverArt";
import ErrorNote from "../../../ui/ErrorNote";

type Read = { doc: EditDoc; topics: Topic[] };

const sameCover = (one: CoverSpec | null, other: CoverSpec) => one?.motif === other.motif && one.seed === other.seed;
const storedCover = (doc: EditDoc) => parseCoverSpec(doc.metadata.cover) ?? null;

/** Where the drawing will be seen, which depends on the post. */
function whereSeen({ status, cover_image }: EditDoc): string {
  if (cover_image) return "Lists and Home show it. The article itself keeps its picture.";
  return status === "published" ? "Readers see it the next time they open the page." : "Readers see it once the post is published.";
}

/**
 * Three covers for a post, picked by its own words (board `redesign/DrawingAndMedia.html` section 5). The big one shows the drawing
 * on the post; only "Use this cover" changes it.
 */
export default function CoverOffer({ name: card, slug }: { /** The same for this card after a reload. */ name: string; slug: string }) {
  const [read, setRead] = useState<Read | null>(null);
  const [round, setRound] = useState(0);
  const [at, setAt] = useState(0);
  const [taken, setTaken] = useState<TakenCover | null>(() => takenOn(card));
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    let isStale = false;
    Promise.all([adminGet(slug), fetchTopics()])
      .then(([doc, topics]) => {
        if (isStale) return;
        setProblem(null);
        setRead({ doc, topics });
      })
      .catch((error) => !isStale && setProblem(failureReason(error, "The post could not be read.")));
    return () => {
      isStale = true;
    };
  }, [slug, asked]);

  const three = useMemo(() => (read ? offeredCovers(read.doc, read.topics, round) : []), [read, round]);

  if (!read) {
    if (!problem) return <div className="ag-cov skel" aria-hidden="true" />;
    return (
      <div className="ag-cov">
        <ErrorNote>{problem}</ErrorNote>
        <div className="acts">
          <button type="button" className="b" onClick={() => setAsked((times) => times + 1)}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const { doc, topics } = read;
  const topic = deriveTopic(doc.metadata);
  const shown = taken?.cover ?? three[at].spec;
  const under = [doc.reading_min && `${doc.reading_min} min`, topics.find(({ key }) => key === topic)?.label].filter(Boolean).join(" · ");

  const save = async (work: () => Promise<TakenCover | null>, otherwise: string) => {
    setIsSaving(true);
    setProblem(null);
    try {
      const now = await work();
      keepTaken(card, now);
      setTaken(now);
    } catch (error) {
      setProblem(failureReason(error, otherwise));
    } finally {
      setIsSaving(false);
    }
  };
  const use = () =>
    save(async () => {
      // Read again: the cover may have been changed since the card was drawn, and Undo has to bring that one back.
      const before = storedCover(await adminGet(slug));
      await adminSetCover(slug, shown);
      return { cover: shown, before };
    }, "The cover was not saved.");
  const undo = ({ cover, before }: TakenCover) =>
    save(async () => {
      if (sameCover(storedCover(await adminGet(slug)), cover)) await adminSetCover(slug, before);
      return null;
    }, "The cover was not put back.");

  return (
    <div className="ag-cov" role="group" aria-label={`Covers for ${doc.title}`}>
      <div aria-live="polite">
        <h4>{taken ? `“${nameOf(taken.cover)}” is the cover now` : "Three that fit this post"}</h4>
        <p>{taken ? whereSeen(doc) : "Press one to see it on the post."}</p>
      </div>
      <div className="pst" style={{ ["--c" as string]: topicColor(topic) }}>
        <span className="cv big">
          <CoverArt key={`${shown.motif} ${shown.seed}`} spec={shown} />
        </span>
        <div>
          <b>{doc.title}</b>
          {under && <small>{under}</small>}
        </div>
      </div>
      {taken ? (
        <div className="said" role="status">
          <span>Cover changed</span>
          <button type="button" disabled={isSaving} onClick={() => void undo(taken)}>
            Undo
          </button>
        </div>
      ) : (
        <>
          <div className="th" style={{ ["--c" as string]: topicColor(topic) }}>
            {three.map(({ spec, name }, index) => (
              <button key={spec.motif} type="button" aria-pressed={index === at} onClick={() => setAt(index)}>
                <span className="cv">
                  <CoverArt spec={spec} />
                </span>
                {name}
              </button>
            ))}
          </div>
          <p className="why" aria-live="polite">
            {three[at].why}
          </p>
          <div className="acts">
            <button type="button" className="b go" disabled={isSaving} onClick={() => void use()}>
              Use this cover
            </button>
            <button
              type="button"
              className="b"
              disabled={isSaving}
              onClick={() => {
                setRound((one) => one + 1);
                setAt(0);
              }}
            >
              Show three others
            </button>
          </div>
        </>
      )}
      {problem && <ErrorNote>{problem}</ErrorNote>}
    </div>
  );
}
