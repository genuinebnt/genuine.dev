"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  compactCount,
  goalHeading,
  nextSlotLabel,
  saveWritingGoal,
  writingStats,
  type WeekMark,
  type WritingStats,
} from "../../../lib/admin/authorTools";
import { failureReason } from "../../../lib/admin/client";
import { useSiteChanges } from "../../../hooks/useSiteChanges";
import LineIcon from "@/components/ui/LineIcon";
import ErrorNote from "../../ui/ErrorNote";

const MARK_CLASS: Record<WeekMark, string> = { published: "y", drafted: "p", missed: "", current: "n" };
const MARK_LABEL: Record<WeekMark, string> = {
  published: "published",
  drafted: "drafted",
  missed: "missed",
  current: "this week",
};
const MAX_GOAL = 31;

/** Writing goals: the month against the goal, the streak, recent words and 26 weeks at a glance. */
export default function WritingGoalsCard() {
  const [stats, setStats] = useState<WritingStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    writingStats().then(setStats, (err) => setError(failureReason(err, "Couldn't load the writing record. Try again.")));
  }, []);

  useEffect(load, [load]);
  useSiteChanges(["settings", "documents"], load);

  const setGoal = async (postsPerMonth: number) => {
    if (!stats || postsPerMonth < 1 || postsPerMonth > MAX_GOAL) return;
    setStats({ ...stats, posts_per_month: postsPerMonth });
    try {
      await saveWritingGoal(postsPerMonth);
      load();
    } catch (err) {
      setError(failureReason(err, "Couldn't save the goal. Try again."));
      load();
    }
  };

  const goal = stats?.posts_per_month ?? 2;
  const slot = stats ? nextSlotLabel(stats.next_slot, new Date()) : null;

  return (
    <section>
      <div className="k-eyebrow" style={{ "--c": "var(--grn)" } as CSSProperties}>
        <span className="dot" />
        Writing goals
      </div>
      <h3>{goalHeading(goal)}</h3>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="ly-tiles at-tiles">
        <div className="ly-tl hot" style={{ "--c": "var(--grn)" } as CSSProperties}>
          <em>This month</em>
          <strong>
            {stats?.published_this_month ?? "–"}
            <span> of {goal}</span>
          </strong>
          {slot && <small>{slot}</small>}
        </div>
        <div className="ly-tl">
          <em>Streak</em>
          <strong>
            {stats?.streak_months ?? "–"}
            <span> month{stats?.streak_months === 1 ? "" : "s"}</span>
          </strong>
        </div>
        <div className="ly-tl">
          <em>Words · 30 d</em>
          <strong>{stats ? compactCount(stats.words_30d) : "–"}</strong>
        </div>
      </div>
      <div>
        <div className="k-lab at-lab">Last 26 weeks · published · drafted · missed</div>
        <div className="at-goal" role="img" aria-label={stripLabel(stats?.weeks ?? [])}>
          {(stats?.weeks ?? []).map((mark, i) => (
            <i key={i} className={MARK_CLASS[mark]} data-tip={MARK_LABEL[mark]} />
          ))}
        </div>
      </div>
      <div className="at-goal-set">
        <span className="k-cap">Goal</span>
        <button type="button" className="k-btn xs" aria-label="One post fewer a month" disabled={!stats || goal <= 1} onClick={() => void setGoal(goal - 1)}>
          <LineIcon name="minus" size={12} />
        </button>
        <b>{goal}</b>
        <button type="button" className="k-btn xs" aria-label="One post more a month" disabled={!stats || goal >= MAX_GOAL} onClick={() => void setGoal(goal + 1)}>
          <LineIcon name="plus" size={12} />
        </button>
        <span className="k-cap">posts a month</span>
      </div>
    </section>
  );
}

function stripLabel(weeks: WeekMark[]): string {
  const count = (mark: WeekMark) => weeks.filter((w) => w === mark).length;
  return `Last ${weeks.length} weeks: ${count("published")} published, ${count("drafted")} drafted, ${count("missed")} missed`;
}
