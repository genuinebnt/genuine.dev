## The model-written editor features, run against a real Gemini model: what broke and is fixed
- A Gemini model counts its thinking against the output cap, so short calls (Test connection, verdicts, summaries) came back empty with `finish_reason=Length`. Gemini calls now get room to think on top of the answer's cap.
- A spent daily free quota: one-shot calls showed the whole JSON error after a pointless wait, and the assistant retried for minutes until it "ran out of time". Both now stop at once when the provider asks for more than two minutes, and say so.
- A run stopped by a rule or a failing model was kept as a finished turn, so reopening it showed an empty answer with no reason. It is kept as failed.
- `docs.list` takes `status` and `kind`: the whole list is longer than a read may return, and the cut hid drafts.
- Interview: source numbers written beside the words (`[a4]`) refused every good sentence, and a `TODO: you` sentence lost its note. The skill also asks for the tool every time and for its markdown as it is.
