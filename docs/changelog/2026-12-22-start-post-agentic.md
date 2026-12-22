## Start a post: interview in the chat, a stricter trace rule, the pick-up brief's proposals, mixed outlines
- `/interview` in the assistant's composer turns on an Interview mode: it follows the new `interview` skill, asks one question at a time, proposes no change, and writes sections only through `interview.write_section`, which checks each sentence against your own messages of that conversation. The switch shows "Interview" while it is on.
- The trace rule now refuses a sentence that only cites something: besides numbers and code, a name must be in what is cited, and the sentence must share a word or figure with it. Before, any sentence naming a fact id passed. An outline title with a figure no fact has is refused.
- The interview questions in the Start a post panel are asked under the same skill, so how to interview is written once.
- Pick up where I left off: "You were in" comes from the last saved edit in the revisions (section and paragraph), not the last cursor position in this browser, and the card lists the proposals waiting for the post with a link to the inbox. It uses your recipe changes.
- Mixing outlines: each section is picked once (tap again to take it out), in the order tapped, with the facts of every shape that had it, and the mix survives a reload.
- Fixed: "Another shape" on the outline step jumped to an empty draft step.
