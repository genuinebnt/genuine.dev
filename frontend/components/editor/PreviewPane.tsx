"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildDocMetadata } from "../../lib/editor/formState";
import { PREVIEW_READY, previewMessage, type PreviewTheme } from "../../lib/editor/draftPreview";
import { PHONE_QUERY } from "../../lib/phone";
import { isLightTheme } from "../../lib/theme";
import type { EditorSession } from "./useEditorSession";

const DEVICES = {
  phone: { label: "Phone", width: 390 },
  tablet: { label: "Tablet", width: 820 },
  desktop: { label: "Desktop", width: 1180 },
} as const;
type Device = keyof typeof DEVICES;

/** Until the writer picks one: the device in their hand. */
const ownDevice = (): Device => (window.matchMedia(PHONE_QUERY).matches ? "phone" : "desktop");

const DEVICE_KEY = "ed-preview-device";
const THEME_KEY = "ed-preview-theme";

function remembered<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return allowed.includes(stored as T) ? (stored as T) : fallback;
  } catch {
    return fallback;
  }
}

const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

/** The draft in the site's own post page, at the width and in the theme a reader would have. */
export function PreviewPane({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const { fields, rendered, stats, initial } = session;
  const [device, setDevice] = useState<Device>("desktop");
  const [theme, setTheme] = useState<PreviewTheme>("dark");
  const [frameReady, setFrameReady] = useState(false);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const frame = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDevice(remembered(DEVICE_KEY, ["phone", "tablet", "desktop"] as const, ownDevice()));
    setTheme(remembered(THEME_KEY, ["dark", "light"] as const, isLightTheme() ? "light" : "dark"));
  }, []);

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setStage({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === frame.current?.contentWindow && (event.data as { type?: unknown })?.type === PREVIEW_READY) setFrameReady(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const message = useMemo(() => {
    if (!rendered) return null;
    return previewMessage(
      {
        slug: fields.slug,
        title: fields.title,
        summary: fields.summary,
        html: rendered.html,
        readingMinutes: rendered.reading_min,
        words: stats.words,
        kind: fields.kind,
        coverImage: fields.coverImage,
        metadata: buildDocMetadata(initial.metadata ?? {}, fields),
        series: fields.seriesName.trim() ? { name: fields.seriesName.trim(), part: Math.max(1, Math.trunc(Number(fields.seriesPart)) || 1), label: fields.seriesLabel.trim() || null } : null,
      },
      theme,
      new Date().toISOString().slice(0, 10),
    );
  }, [rendered, fields, stats.words, initial.metadata, theme]);

  useEffect(() => {
    if (frameReady && message) frame.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [frameReady, message]);

  // On a phone narrower than the model one, the page is as wide as that phone and nothing is shrunk.
  const width = device === "phone" && stage.width > 0 ? Math.min(DEVICES.phone.width, Math.floor(stage.width)) : DEVICES[device].width;
  // The frame is laid out at the device's width so the page's own breakpoints apply, then shrunk to fit the room.
  const scale = stage.width > 0 ? Math.min(1, stage.width / width) : 1;
  const choose = <T extends string>(key: string, set: (value: T) => void) => (value: T) => {
    set(value);
    remember(key, value);
  };

  return (
    <div className="ed-pv">
      <div className="bar">
        <div className="k-seg" role="group" aria-label="Device">
          {(Object.keys(DEVICES) as Device[]).map((id) => (
            <button key={id} type="button" className={id === device ? "on" : ""} aria-pressed={id === device} onClick={() => choose<Device>(DEVICE_KEY, setDevice)(id)}>
              {DEVICES[id].label}
            </button>
          ))}
        </div>
        <div className="k-seg" role="group" aria-label="Theme">
          {(["dark", "light"] as const).map((id) => (
            <button key={id} type="button" className={id === theme ? "on" : ""} aria-pressed={id === theme} onClick={() => choose<PreviewTheme>(THEME_KEY, setTheme)(id)}>
              {id === "dark" ? "Dark" : "Light"}
            </button>
          ))}
        </div>
        <span className="cap">{width} px · live from the draft</span>
        <span className="sp" />
        <button type="button" className="k-btn xs" onClick={onClose}>
          Back to editing <kbd>esc</kbd>
        </button>
      </div>
      <div ref={stageRef} className="stage">
        <div className="dev" style={{ width: width * scale, height: stage.height > 0 ? stage.height : undefined }}>
          <iframe
            ref={frame}
            title="Preview of the post as readers see it"
            src="/draft-preview"
            style={{ width, height: stage.height > 0 ? stage.height / scale : "100%", transform: `scale(${scale})` }}
          />
        </div>
      </div>
    </div>
  );
}
