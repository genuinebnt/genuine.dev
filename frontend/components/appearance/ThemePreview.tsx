import { ProgressLine } from "../ui/ProgressLine";
import type { CSSProperties } from "react";
import { customAccent } from "../../lib/accentCustom";
import { isCustomAccent, resolveFamily, type ReaderLook } from "../../lib/theme";
import { topicColor } from "../../lib/topic";
import TopicPill from "../ui/TopicPill";

/** A series is violet on every page, whatever the accent (`PostPage`, `SeriesPanel`). */
const SERIES_COLOUR = { "--c": "var(--vio)" } as CSSProperties;
/** The contents marker sits on the first link; on a post `PostContents` measures the place. */
const MARKER_AT = { "--mk-y": "6px" } as CSSProperties;

/** The attributes and variables `applyTheme` sets on `<html>` for an accent, for this element instead. */
function accentProps(accent: string): { "data-accent"?: string; style?: CSSProperties } {
  if (!isCustomAccent(accent)) return { "data-accent": accent || undefined };
  const { dark, light } = customAccent(accent);
  return { "data-accent": "custom", style: { "--acc-custom-dark": dark.hex, "--acc-custom-light": light.hex } as CSSProperties };
}

/**
 * A sample post page drawn in a chosen theme, mode and accent (Themes board `.pvw`). The theme
 * attributes sit on this element rather than on `<html>`, so the owner can try a look without
 * changing the page they are on. Each part takes its colour from what a real post's does.
 */
export function ThemePreview({ family, light, accent }: ReaderLook) {
  return (
    <div
      className="pvw"
      data-theme={resolveFamily(family, light)}
      {...accentProps(accent)}
      aria-label="Preview of the selected look"
      role="img"
    >
      <div className="pvw-page">
        <div>
          <div className="ly-crumb" style={SERIES_COLOUR}>
            <span>Lock-free data structures</span>
            <i>/</i>
            <span>Part 1</span>
          </div>
          <h1 className="h-hero">
            Writing a lock-free <em className="rgb">queue.</em>
          </h1>
          <div className="px" style={{ marginTop: 10, fontSize: 16 }}>
            <p>
              A <code>Mutex&lt;VecDeque&lt;T&gt;&gt;</code> is fine until a thread holding the lock gets descheduled.
              Lock-free means <strong>some thread always makes progress</strong>: load → check → CAS → retry, as in{" "}
              <a>the original paper</a>.
            </p>
            <div className="callout">
              <div className="ctitle">Before you start</div>
              <p>
                Everything here uses <code>unsafe</code>. Run it under Miri.
              </p>
            </div>
            <div className="aside">
              <div className="avatar">gb</div>
              <div>
                <div className="who">gb · from the first draft</div>
                <div className="say">
                  <p>I was convinced tail could never lag.</p>
                </div>
              </div>
            </div>
            <figure className="cb">
              <div className="cb-h">
                <span className="fn">src/queue.rs</span>
                <span className="lang">rust</span>
              </div>
              <pre>
                <span className="ln">
                  <span className="g">1</span>
                  <span className="tx">
                    <span className="k-kw">struct</span> <span className="k-ty">Node</span>
                    {"<"}
                    <span className="k-ty">T</span>
                    {"> { value: "}
                    <span className="k-ty">Option</span>
                    {"<"}
                    <span className="k-ty">T</span>
                    {">, next: "}
                    <span className="k-ty">AtomicPtr</span>
                    {"<"}
                    <span className="k-ty">Node</span>
                    {"<"}
                    <span className="k-ty">T</span>
                    {">> }"}
                  </span>
                </span>
                <span className="ln hl">
                  <span className="g">2</span>
                  <span className="tx">
                    <span className="k-kw">let</span> ok = tail.<span className="k-fn">compare_exchange</span>
                    {"("}
                    <span className="k-fn">null_mut</span>
                    {"(), node, "}
                    <span className="k-ty">Release</span>
                    {", "}
                    <span className="k-ty">Relaxed</span>
                    {")."}
                    <span className="k-fn">is_ok</span>
                    {"(); "}
                    <span className="k-com">{"// != Err"}</span>
                  </span>
                </span>
              </pre>
            </figure>
          </div>
        </div>
        <div className="pvw-rail">
          <div className="rdbar">
            <div className="t">
              <span>On this page</span>
              <b>40%</b>
            </div>
            <ProgressLine percent={40} />
          </div>
          <div className="toc" data-marker="on" style={MARKER_AT}>
            <span className="toc-mk" />
            <a className="on">The queue</a>
            <a>Where the tail lags</a>
          </div>
          <div className="ly-pn">
            <h5 className="ly-pnh">
              <span>Series · 1 of 3</span>
            </h5>
            <ol className="ly-path" style={SERIES_COLOUR}>
              <li>
                <span className="ly-ps cur">
                  <i />
                  <div>
                    <b>A lock-free queue</b>
                    <span>reading</span>
                  </div>
                </span>
              </li>
              <li>
                <span className="ly-ps">
                  <i />
                  <div>
                    <b>Reclaiming memory</b>
                    <span>16 min</span>
                  </div>
                </span>
              </li>
            </ol>
          </div>
          <div className="k-chips">
            <TopicPill label="systems" color={topicColor("systems")} />
            <span className="k-chip">#atomics</span>
            <span className="k-pill c" style={{ "--c": "var(--grn)" } as CSSProperties}>
              LIVE
            </span>
            <span className="k-pill c" style={{ "--c": "var(--warn)" } as CSSProperties}>
              DRAFT
            </span>
          </div>
          <div className="pvw-actions">
            <span className="k-btn go">Subscribe</span>
            <span className="k-btn">RSS</span>
          </div>
          <div className="like on">
            <svg viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5z" />
            </svg>
            Liked<em>· 143</em>
          </div>
        </div>
      </div>
    </div>
  );
}
