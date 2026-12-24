"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { nearestMark, type Tape } from "../../lib/footer";
import { topicColor } from "../../lib/topic";

/**
 * Every post of the last year on a time axis, with one of them read out above it. A mouse previews
 * on hover and opens on click; a finger scrubs, and opens from the title. The track is one slider
 * and the bars are only drawn: forty links a few pixels wide would be forty targets nobody can hit.
 */
export function Timeline({ marks, slots, months, topics }: Tape) {
  const router = useRouter();
  const track = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(marks.length - 1);
  const [litTopic, setLitTopic] = useState<string | null>(null);
  const [growth, setGrowth] = useState<"grown" | "waiting" | "growing">("grown");
  const pointer = useRef("mouse");
  const mark = marks[selected] ?? marks[marks.length - 1];

  // The bars grow once, the first time the track is scrolled to. They wait at nothing out of sight: taken away only when they are seen,
  // they would blink. A track that is on screen from the start stays as it is.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return setGrowth("waiting");
      setGrowth((before) => (before === "waiting" ? "growing" : before));
      seen.disconnect();
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  // Under a theme they do not grow (`_footer.scss`). Done either way, or they would grow again when the theme is taken off.
  useEffect(() => {
    if (growth !== "growing") return;
    const animations = Array.from(track.current!.querySelectorAll(".ft2-bar"), (bar) => bar.getAnimations()).flat();
    void Promise.allSettled(animations.map(({ finished }) => finished)).then(() => setGrowth("grown"));
  }, [growth]);

  function pick(e: React.PointerEvent | React.MouseEvent) {
    const box = track.current!.getBoundingClientRect();
    const fromStart = getComputedStyle(track.current!).direction === "rtl" ? box.right - e.clientX : e.clientX - box.left;
    const index = nearestMark(marks, fromStart / box.width, (box.bottom - e.clientY) / box.height);
    setSelected(index);
    return index;
  }

  function onClick(e: React.MouseEvent) {
    const { href } = marks[pick(e)];
    if (pointer.current !== "mouse") return;
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank", "noopener");
    else router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") return router.push(mark.href);
    const last = marks.length - 1;
    const next = { ArrowLeft: selected - 1, ArrowDown: selected - 1, ArrowRight: selected + 1, ArrowUp: selected + 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setSelected(Math.min(last, Math.max(0, next)));
  }

  return (
    <div className="ft2-time">
      <p className="ft2-say">Posts of the last year. Touch a bar to see which.</p>
      <div className="ft2-out" style={{ "--c": topicColor(mark.topic) } as CSSProperties}>
        <Link className="ft2-out-t" href={mark.href}>{mark.title}</Link>
        <p className="ft2-out-m">
          {mark.topic && <span className="rail-tp">{topics.find((t) => t.key === mark.topic)?.label}</span>}
          <span>{mark.facts}</span>
        </p>
        <p className="ft2-out-s">{mark.summary}</p>
      </div>

      <div
        ref={track}
        className={`ft2-track${growth === "grown" ? "" : ` ${growth}`}${litTopic ? " sifted" : ""}`}
        style={{ "--slots": slots } as CSSProperties}
        role="slider"
        tabIndex={0}
        aria-label="Posts from the last year by date. Enter opens the one chosen."
        aria-valuemin={1}
        aria-valuemax={marks.length}
        aria-valuenow={selected + 1}
        aria-valuetext={`${mark.title}, ${mark.facts}`}
        onPointerDown={(e) => {
          pointer.current = e.pointerType;
          pick(e);
        }}
        onPointerMove={pick}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        {marks.map((m, i) => (
          <i
            key={m.href}
            className={`ft2-bar${i === selected ? " on" : ""}${m.topic === litTopic ? " lit" : ""}`}
            style={{ "--x": m.x, "--b": m.base, "--h": m.height, "--c": topicColor(m.topic) } as CSSProperties}
            aria-hidden="true"
          />
        ))}
        <i className="ft2-now" aria-hidden="true" />
      </div>
      <div className="ft2-months" aria-hidden="true">
        {months.map((month) => (
          <span key={month.x} style={{ "--x": month.x } as CSSProperties}>{month.label}</span>
        ))}
      </div>

      <ul className="ft2-key">
        {topics.map((topic) => (
          <li key={topic.key} style={{ "--c": topicColor(topic.key) } as CSSProperties}>
            <Link
              href={`/topics/${topic.key}`}
              onPointerEnter={() => setLitTopic(topic.key)}
              onPointerLeave={() => setLitTopic(null)}
              onFocus={() => setLitTopic(topic.key)}
              onBlur={() => setLitTopic(null)}
            >
              <i aria-hidden="true" />
              {topic.label} <span>{topic.posts}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
