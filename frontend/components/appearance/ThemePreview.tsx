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
            <figure className="code">
              <div className="chead">
                <span className="cfile">src/queue.rs</span>
                <span className="clang">rust</span>
              </div>
              <pre>
                <span className="code-line">
                  <span className="ln">1</span>
                  <span className="code-txt">
                    <span className="keyword">struct</span> <span className="entity">Node</span>
                    {"<"}
                    <span className="entity">T</span>
                    {"> { value: "}
                    <span className="entity">Option</span>
                    {"<"}
                    <span className="entity">T</span>
                    {">, next: "}
                    <span className="entity">AtomicPtr</span>
                    {"<"}
                    <span className="entity">Node</span>
                    {"<"}
                    <span className="entity">T</span>
                    {">> }"}
                  </span>
                </span>
                <span className="code-line hl">
                  <span className="ln">2</span>
                  <span className="code-txt">
                    <span className="keyword">let</span> ok = tail.<span className="entity">compare_exchange</span>
                    {"("}
                    <span className="entity">null_mut</span>
                    {"(), node, "}
                    <span className="entity">Release</span>
                    {", "}
                    <span className="entity">Relaxed</span>
                    {")."}
                    <span className="entity">is_ok</span>
                    {"(); "}
                    <span className="comment">{"// != Err"}</span>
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
