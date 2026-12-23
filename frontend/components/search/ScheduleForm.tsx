"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import type { AdminItem } from "../../lib/admin/types";
import { relativeTime } from "../../lib/library";
import { parseWhen, schedulable, whenText } from "../../lib/search/lifecycle";
import { KeyHint } from "../KeyHint";
import { Icon } from "./icons";

const MOST = 8;

/**
 * "Schedule a post" asked in the search bar: which one, found by typing, then when, in words ("friday 9am"). ⇥ goes between the
 * two, ↵ takes the post and then the time, and the time as it was read stands at the foot before anything is changed.
 */
export default function ScheduleForm({ items, phone, onBack, onSchedule }: { items: AdminItem[]; phone: boolean; onBack: () => void; onSchedule: (item: AdminItem, at: Date) => void }) {
  const [words, setWords] = useState("");
  const [post, setPost] = useState<AdminItem | null>(null);
  const [when, setWhen] = useState("");
  const [selected, setSelected] = useState(0);
  const postBox = useRef<HTMLInputElement>(null);
  const whenBox = useRef<HTMLInputElement>(null);

  const found = useMemo(() => schedulable(items, post ? "" : words).slice(0, MOST), [items, post, words]);
  const read = parseWhen(when, new Date());
  // Words before the time are not a time: "next month friday" must not pass as Friday.
  const at = read && read.title === "" ? read.at : null;

  useEffect(() => postBox.current?.focus(), []);

  function choose(item: AdminItem) {
    setPost(item);
    setWords(item.title);
    whenBox.current?.focus();
  }

  function finish() {
    if (post && at) onSchedule(post, at);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const inPost = event.currentTarget === postBox.current;
    if (event.key === "Escape" || (event.key === "Backspace" && event.currentTarget.value === "")) {
      event.preventDefault();
      event.stopPropagation();
      if (inPost) onBack();
      else postBox.current?.focus();
    } else if (event.key === "Tab") {
      event.preventDefault();
      if (inPost && !post && found[selected]) choose(found[selected]);
      else (inPost ? whenBox : postBox).current?.focus();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!inPost) finish();
      else if (post) whenBox.current?.focus();
      else if (found[selected]) choose(found[selected]);
    } else if (inPost && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      setSelected((now) => Math.max(0, Math.min(found.length - 1, now + (event.key === "ArrowDown" ? 1 : -1))));
    }
  }

  const status = (item: AdminItem) => (item.status === "scheduled" && item.scheduled_at ? whenText(item.scheduled_at) : "Draft");

  return (
    <>
      <div className="sp-in sp-form">
        <button type="button" className="sp-back" aria-label="Back to the search" onClick={onBack}>
          <Icon name="back" />
        </button>
        {!phone && <b>Schedule</b>}
        <input
          {...fieldProps("search")}
          ref={postBox}
          className="sp-field"
          value={words}
          onChange={(event) => {
            setWords(event.target.value);
            setPost(null);
            setSelected(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Which post?"
          aria-label="Post to schedule"
        />
        <input {...fieldProps("search")} ref={whenBox} className="sp-field when" value={when} onChange={(event) => setWhen(event.target.value)} onKeyDown={onKeyDown} placeholder="friday 9am" aria-label="When to publish it" />
      </div>
      <div className="sp-main">
        <ul className="sp-hits" role="listbox" aria-label="Drafts and scheduled posts">
          <li role="presentation">
            <span className="sp-grp">{post ? "Publish this one" : "Drafts and scheduled posts"}</span>
          </li>
          {(post ? [post] : found).map((item, index) => (
            <li key={item.slug} role="option" aria-selected={post !== null || index === selected}>
              <button type="button" tabIndex={-1} className={`sp-opt${post !== null || index === selected ? " sp-sel" : ""}`} onMouseMove={() => index !== selected && setSelected(index)} onClick={() => choose(item)}>
                <span className="ic">
                  <Icon name="doc" />
                </span>
                <span className="tx">
                  <span>{item.title}</span>
                  <small>edited {relativeTime(item.updated_at, new Date())}</small>
                </span>
                <small>{status(item)}</small>
              </button>
            </li>
          ))}
          {!post && found.length === 0 && (
            <li role="presentation">
              <p className="sp-act-none">{words ? "No draft by that name" : "No drafts or scheduled posts"}</p>
            </li>
          )}
        </ul>
      </div>
      <div className="sp-foot">
        <span className="sp-foot-l" role="status">
          <Icon name="clock" />
          {at ? whenText(at) : when ? phone ? "Like “friday 9am”" : "A time to come, like “friday 9am” or “in 3 days”" : phone ? "Nothing changes yet" : "Nothing changes until you press Schedule"}
        </span>
        <button type="button" onClick={finish} disabled={!post || !at}>
          Schedule {!phone && <KeyHint>↵</KeyHint>}
        </button>
      </div>
    </>
  );
}
