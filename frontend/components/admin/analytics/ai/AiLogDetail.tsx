"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import { HELD_PARTS, lineTitle, resultOf, sameTextNote, shareText, starterText, stepWords, whyText, type HeldParts, type LogLine } from "../../../../lib/admin/aiUsage";
import { countText, waitText } from "../../../../lib/admin/figures";
import { handToAssistant } from "../../../../lib/agent/dock";

/** What one line of the log was made of: what ran, how it went, what its largest request held, and its steps in order. */
export default function AiLogDetail({ line }: { line: LogLine }) {
  const router = useRouter();
  const pathname = usePathname();
  const result = resultOf(line);
  const why = whyText(line);
  const again = sameTextNote(line);
  const { conversation, slug } = line;
  return (
    <div className="aiu-dt">
      <h4>{lineTitle(line)}</h4>
      <span className="aiu-res" data-tone={result.tone}>
        {result.word}
      </span>
      {why && <p>{why}</p>}
      <div className="ly-kv">
        <Fact name="What ran" value={line.name} />
        <Fact name="Started by" value={starterText(line)} />
        <Fact name={line.models.length > 1 ? "Models" : "Model"} value={line.models.join(", ") || "Not known"} />
        <Fact name="Requests" value={countText(line.requests)} />
        <Fact name="Sent" value={`${countText(line.sent)} tokens`} />
        <Fact name="Came back" value={`${countText(line.back)} tokens`} />
        <Fact name={line.repeats ? "Each took" : "Took"} value={waitText(line.took_ms)} />
      </div>
      {again && <p>{again}</p>}
      {line.held && <WhatItHeld held={line.held} />}
      {line.steps && (
        <>
          <h5 className="ly-pnh">
            <span>Step by step</span>
          </h5>
          <ol className="aiu-stp">
            {line.steps.map((step, index) => (
              <li key={index}>
                <b>{index + 1}</b>
                <span>{stepWords(step)}</span>
                <b>{waitText(step.took_ms)}</b>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="aiu-note">The words are not kept in the log.</p>
      {(conversation || slug) && (
        <div className="aiu-acts">
          {conversation && (
            <button type="button" className="k-btn" onClick={() => handToAssistant({ thread: conversation }, pathname, router.push)}>
              Open the conversation
            </button>
          )}
          {slug && (
            <Link className="k-btn" href={`/admin/edit/${slug}`}>
              Open the post
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <div>
      <span>{name}</span>
      <b data-tip={value.length > 26 ? value : undefined}>{value}</b>
    </div>
  );
}

function WhatItHeld({ held }: { held: HeldParts }) {
  const parts = HELD_PARTS.filter((part) => held[part.key] > 0);
  const all = parts.reduce((sum, part) => sum + held[part.key], 0);
  if (all === 0) return null;
  return (
    <>
      <h5 className="ly-pnh">
        <span>What one request held</span>
      </h5>
      <div className="aiu-prt" aria-hidden="true">
        {parts.map((part) => (
          <i key={part.key} style={{ "--c": part.color, flexGrow: held[part.key] } as CSSProperties} />
        ))}
      </div>
      <ul className="aiu-leg">
        {parts.map((part) => (
          <li key={part.key} style={{ "--c": part.color } as CSSProperties}>
            <i className="aiu-dot" />
            {part.label}
            <b>{shareText(held[part.key], all)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}
