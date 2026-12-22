## The model-written editor features, run against a real Gemini model: what broke and is fixed
- A Gemini model counts its thinking against the output cap, so short calls (Test connection, verdicts, summaries) came back empty with `finish_reason=Length`. Gemini calls now get room to think on top of the answer's cap.
- A spent daily free quota: one-shot calls showed the whole JSON error after a pointless wait, and the assistant retried for minutes until it "ran out of time". Both now stop at once when the provider asks for more than two minutes; one-shot calls say when it resets.
- A run stopped by a rule or a failing model was kept as a finished turn, so reopening it showed an empty answer with no reason. It is kept as failed.
- `docs.list` takes `status` and `kind`: the whole list is longer than a read may return, and the cut hid drafts.
- Interview: source numbers written beside the words (`[a4]`) refused every good sentence, and a `TODO: you` sentence lost its note. The skill also asks for the tool every time, for its markdown as it is, and for a plain refusal (not giving up) when asked to invent.
- Start a post: an answer said in words is no longer repeated as a code block, and a host name capitalised to open a sentence ("Worker-3") is no longer refused as unknown.
- Series continuity: the recap and next lines are asked to open with "Last time," and "Next,", and the other common openers are recognised, so a second check replaces them instead of adding another.
- A rewrite that writes 40000 as 40,000 no longer warns that the number was dropped.
