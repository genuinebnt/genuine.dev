import type { CSSProperties } from "react";
import { resolveFamily } from "../../lib/theme";

type Props = {
  /** Theme family key whose palette the page is drawn in. */
  family: string;
  light: boolean;
  /** An accent preset, or `theme` for the family's own. */
  accent: string;
};

const CRUMB_COLOUR = { "--c": "var(--vio)" } as CSSProperties;
const CHIP_COLOUR = { "--c": "var(--acc)" } as CSSProperties;

/**
 * A sample post page drawn in a chosen theme, mode and accent (Themes board `.pvw`). The theme
 * attributes sit on this element rather than on `<html>`, so the owner can try a look without
 * changing the page they are on.
 */
export function ThemePreview({ family, light, accent }: Props) {
  return (
    <div
      className="pvw"
      data-theme={resolveFamily(family, light)}
      data-accent={accent === "theme" ? undefined : accent}
      aria-label="Preview of the selected look"
      role="img"
    >
      <div className="pvw-page">
        <div>
          <div className="ly-crumb" style={CRUMB_COLOUR}>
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
              Lock-free means <strong>some thread always makes progress</strong>: load → check → CAS → retry.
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
          <div className="ly-pn">
            <h5 className="ly-pnh">
              <span>Series · 1 of 3</span>
            </h5>
            <ol className="ly-path" style={CRUMB_COLOUR}>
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
            <span className="k-chip on" style={CHIP_COLOUR}>
              Rust
            </span>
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
