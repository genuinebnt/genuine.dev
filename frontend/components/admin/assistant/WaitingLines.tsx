/** Grey lines in the shape of an answer, shown while a run has said nothing yet (AGENT-PLAN §53, after the first 0.3 s). */
export default function WaitingLines() {
  return (
    <div className="ag-lines" aria-hidden="true">
      <span style={{ ["--w" as string]: "92%" }} />
      <span style={{ ["--w" as string]: "78%" }} />
      <span style={{ ["--w" as string]: "56%" }} />
    </div>
  );
}
