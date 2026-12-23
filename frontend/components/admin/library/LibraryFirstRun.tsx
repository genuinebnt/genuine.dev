"use client";

import { SmoothFill } from "../../SmoothFill";
import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { adminGetAiSettings } from "../../../lib/admin/client";
import { fetchSiteProfile, type SiteProfile } from "../../../lib/siteProfile";
import { fetchSiteTheme } from "../../../lib/siteTheme";
import { THEME_FAMILIES, type SiteTheme } from "../../../lib/theme";

/** The board's "genuine.dev · copper": the site's family (light then dark when they differ), then how many readers can switch between. */
function lookOf(theme: SiteTheme): string {
  const name = (key: string) => THEME_FAMILIES.find((f) => f.key === key)?.name ?? key;
  const family = [...new Set([theme.light_theme, theme.dark_theme])].map(name).join(" / ");
  const choices = theme.reader_families.length;
  return choices > 1 ? `${family} · ${choices} for readers` : family;
}

type Step = { title: string; detail: string; href: string; done: boolean; action: "edit" | "start" | "skip" };

/**
 * The Library before anything is written (docs/redesign Empty, "Admin · first run"):
 * a setup checklist. Each step reads the setting it stands for, so a finished step
 * shows what was chosen.
 */
export default function LibraryFirstRun() {
  const [profile, setProfile] = useState<SiteProfile | null>(null);
  const [theme, setTheme] = useState<SiteTheme | null>(null);
  const [aiKey, setAiKey] = useState<boolean | null>(null);

  useEffect(() => {
    fetchSiteProfile().then(setProfile, () => setProfile(null));
    fetchSiteTheme().then(setTheme, () => setTheme(null));
    adminGetAiSettings().then((ai) => setAiKey(Boolean(ai.api_key_masked)), () => setAiKey(false));
  }, []);

  const steps: Step[] = [
    {
      title: "Name and tagline",
      detail: profile ? profile.brand : "…",
      href: "/admin/settings/site",
      done: Boolean(profile?.brand.trim() && profile.tagline.trim()),
      action: "edit",
    },
    {
      title: "Pick a look",
      detail: theme ? lookOf(theme) : "…",
      href: "/admin/settings/appearance",
      done: theme !== null,
      action: "edit",
    },
    { title: "Write the first post", detail: "a post or a wiki page", href: "/admin/new", done: false, action: "start" },
    {
      title: "AI, optional",
      detail: aiKey ? "a provider key is set" : "off until you add a key",
      href: "/admin/settings/ai#set-ai-key",
      done: aiKey === true,
      action: "skip",
    },
  ];
  const done = steps.filter((s) => s.done).length;

  return (
    <div className="ly-page">
      <section className="lb-first">
        <div className="lb-eyebrow" style={{ "--c": "var(--grn)" } as CSSProperties}>
          <span className="hd-dot ping" />
          Welcome
        </div>
        <h1 className="ly-h1">
          Let&apos;s get the site <em className="rgb">ready.</em>
        </h1>
        <div className="k-rdbar" style={{ "--c": "var(--grn)" } as CSSProperties}>
          <div className="lb-rdt">
            <span>Setup</span>
            <b>
              {done} of {steps.length}
            </b>
          </div>
          <i>
            <SmoothFill percent={Math.round((done / steps.length) * 100)} />
          </i>
        </div>
        <div className="lb-steps">
          {steps.map((step, i) => (
            <Link key={step.title} className={`lb-step${step.done ? " done" : ""}`} href={step.href}>
              <i>{step.done ? "✓" : i + 1}</i>
              <span>
                <b>{step.title}</b>
                <small>{step.detail}</small>
              </span>
              {step.action === "start" ? <span className="k-btn go xs">Start</span> : <span className="k-cap">{step.done ? "edit" : step.action}</span>}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
