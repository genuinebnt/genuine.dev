"use client";

import Link from "next/link";
import type { ProjectCardProps } from "./ProjectCard";
import ProjectStatusBadge from "./ProjectStatusBadge";
import { topicColor } from "../lib/topic";

/** Grid-mode counterpart to `ProjectCard`'s row — same props, `.feat-card`
 *  shell. Links footer stays pinned to the card bottom via `.fc-actions`'s
 *  `margin-top: auto`, regardless of description length. */
export function ProjectGridCard({
  href,
  slug,
  name,
  description,
  accentColor,
  topic = "",
  status = null,
  tech = [],
  github,
  browse,
  footer,
  onNavigate,
}: ProjectCardProps) {
  return (
    <div
      className="feat-card"
      onClick={onNavigate}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onNavigate?.();
        }
      }}
      role="link"
      tabIndex={0}
      aria-label={`Open ${name} case study`}
    >
      <div className="fc-bar" style={{ background: accentColor }} />
      <div className="fc-body">
        <div className="fc-toprow">
          {topic ? (
            <span className="fc-tag" style={{ color: topicColor(topic) }}>
              {topic}
            </span>
          ) : tech[0] ? (
            <span className="fc-tag" style={{ color: accentColor }}>
              {tech[0].toLowerCase()}
            </span>
          ) : (
            <span className="fc-tag" style={{ color: "var(--faint)" }}>
              {slug}
            </span>
          )}
          <ProjectStatusBadge status={status} />
        </div>
        <div className="fc-title">{name}</div>
        {description && <div className="fc-summary">{description}</div>}
        {tech.length > 0 && (
          <div className="pt-tags fc-chips">
            {tech.map((t) => (
              <span key={t} className="pt-tag">
                {t}
              </span>
            ))}
          </div>
        )}
        <div className="fc-actions">
          <Link href={href} className="ra" onClick={(e) => e.stopPropagation()}>
            {footer ?? "case study →"}
          </Link>
          {github && (
            <a
              href={github}
              target="_blank"
              rel="noopener noreferrer"
              className="ra"
              onClick={(e) => e.stopPropagation()}
            >
              github →
            </a>
          )}
          {browse && (
            <a
              href={browse}
              target="_blank"
              rel="noopener noreferrer"
              className="ra"
              onClick={(e) => e.stopPropagation()}
            >
              browse →
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
