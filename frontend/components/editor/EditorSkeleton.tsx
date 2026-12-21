import { Bar } from "../ui/Skeleton";

/** What the editor is waiting for, said in the status bar so a slow start reads as progress and not as a hang. */
export type EditorWait = "document" | "renderer";

const WAIT_LABEL: Record<EditorWait, string> = {
  document: "Opening your draft…",
  renderer: "Starting the writing engine…",
};

const bars = (widths: number[], height: number, delayStep = 70) =>
  widths.map((width, index) => <Bar key={index} width={`${width}%`} height={height} delay={index * delayStep} />);

/**
 * The editor's own frame with shimmer where its content will be, so the screen does not change shape when the document
 * arrives. It reuses the workspace classes (`.vtabs`, `.subbar`, `.tstrip`, `.vs`, `.statusb`), which are what keep
 * the geometry identical, and the phone's CSS already hides the parts a phone does not have.
 */
export function EditorSkeleton({ waitingFor }: { waitingFor: EditorWait }) {
  return (
    <div className="ed-ws" aria-busy="true">
      <div className="vtabs">
        <div className="scroll">
          <span className="ed-sk-tab"><Bar width="110px" height={10} /></span>
        </div>
      </div>
      <div className="subbar">
        <Bar width="150px" height={9} />
        <Bar width="260px" height={16} radius={8} delay={80} />
        <span className="sp" />
        <Bar width="76px" height={28} radius={9} delay={160} />
        <Bar width="76px" height={28} radius={9} delay={240} />
      </div>
      <div className="tstrip">
        {Array.from({ length: 9 }, (_, index) => (
          <Bar key={index} width="28px" height={24} radius={7} delay={index * 50} />
        ))}
      </div>
      <div className="vs">
        <div className="act">
          {Array.from({ length: 5 }, (_, index) => (
            <Bar key={index} width="24px" height={24} radius={8} delay={index * 60} />
          ))}
        </div>
        <section className="pane l ed-sk-panel">
          <div className="inner ed-sk-side">
            <Bar width="42%" height={10} />
            {bars([100, 86, 92, 74, 96, 80], 14)}
          </div>
        </section>
        <section className="pane c">
          <div className="ed-sk-page">
            <Bar width="86%" height={42} radius={10} />
            <Bar width="46%" height={12} delay={80} />
            <div className="ed-sk-body">{bars([100, 96, 100, 90, 100, 94, 64], 13)}</div>
            <Bar height={150} radius={14} delay={200} />
            <div className="ed-sk-body">{bars([100, 92, 100, 58], 13, 90)}</div>
          </div>
        </section>
        <section className="pane r ed-sk-panel">
          <div className="inner ed-sk-side">
            <Bar width="50%" height={10} />
            {bars([100, 100, 80, 100, 68], 14)}
            <Bar height={72} radius={12} delay={300} />
          </div>
        </section>
        <div className="ed-rail" />
      </div>
      <div className="statusb">
        <span aria-hidden="true">{WAIT_LABEL[waitingFor]}</span>
      </div>
      {/* The status bar is hidden on a phone, so the announcement lives outside it. */}
      <span className="k-sk-live" role="status">{WAIT_LABEL[waitingFor]}</span>
    </div>
  );
}
