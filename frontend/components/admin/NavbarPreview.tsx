"use client";

import { Fragment } from "react";
import {
  layoutStyle,
  visibleSections,
  widgetsForSide,
  type NavbarSettings,
  type NavbarSide,
  type NavbarWidgetId,
} from "../../lib/navbar";
import { BellIcon, MoonIcon, PlayIcon, SearchIcon } from "../navbar/icons";

/**
 * A still of the navbar as the current draft would render it.
 *
 * Deliberately not the live components: widgets here would run timers, fetch
 * notifications and apply session themes while the owner is only *previewing* a
 * layout. Same class names, same tokens, inert content.
 */
function WidgetSample({ id }: { id: NavbarWidgetId }) {
  switch (id) {
    case "clock":
      return (
        <span className="nav-clock">
          <span className="nav-clock-time">
            <span className="nav-clock-live" aria-hidden />
            09:41:07
          </span>
          <span className="nav-clock-meta">Mon, 10 Aug · Kolkata</span>
        </span>
      );
    case "status":
      return <span className="nav-status">shipping the graph view</span>;
    case "appearance":
      return (
        <span className="nav-ic-btn">
          <MoonIcon />
        </span>
      );
    case "theme":
      return (
        <span className="nav-ic-btn">
          <span className="nav-theme-dot" style={{ background: "var(--acc)" }} aria-hidden />
        </span>
      );
    case "pomodoro":
    case "countdown":
      return (
        <span className="nav-timer">
          <span className="nav-timer-display">{id === "pomodoro" ? "25:00" : "5:00"}</span>
          <span className="nav-mini-btn">
            <PlayIcon />
          </span>
        </span>
      );
    case "notifications":
      return (
        <span className="nav-ic-btn nav-notif">
          <BellIcon />
        </span>
      );
    case "search":
      return (
        <span className="nav-search-btn">
          <SearchIcon />
          <span className="nav-search-label">Search</span>
          <span className="nav-search-kbd">⌘K</span>
        </span>
      );
    default:
      return null;
  }
}

function Cluster({ settings, side }: { settings: NavbarSettings; side: NavbarSide }) {
  const ids = widgetsForSide(settings, side);
  if (ids.length === 0) return null;

  return (
    <div className={`nav-cluster nav-cluster-${side}`}>
      {ids.map((id, index) => (
        <Fragment key={id}>
          {index > 0 && settings.layout.dividers && <span className="nav-div" aria-hidden />}
          <div className="nav-w">
            <WidgetSample id={id} />
          </div>
        </Fragment>
      ))}
    </div>
  );
}

export default function NavbarPreview({ settings }: { settings: NavbarSettings }) {
  const { layout } = settings;
  const sections = visibleSections(settings);

  return (
    <div className="nav-preview">
      <div className="nav-preview-bar nav-inner" style={layoutStyle(layout)}>
        <span className="logo">genuine.dev</span>

        <div className={`nav-links links-${layout.linkStyle}`}>
          {sections.map((section, index) => (
            <span
              key={section.id}
              className={`nlink${index === 0 ? " active" : ""}`}
              style={{ "--seg": section.tint } as React.CSSProperties}
            >
              {section.label}
            </span>
          ))}
          {layout.adminEntry === "link" && <span className="nlink admin">Admin ✦</span>}
        </div>

        <Cluster settings={settings} side="left" />
        <div className="nav-spacer" />
        <Cluster settings={settings} side="right" />

        {layout.adminEntry === "button" && <span className="nav-cta">Admin</span>}
      </div>
    </div>
  );
}
