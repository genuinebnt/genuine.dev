## Auto picks the model for your work
- Settings > AI has a new choice, "Who does your work". It stays on "Your model" until changed. "Auto" lets the readers' lighter model start on small things and has your model do the rest (ADR 2026-12-25-light-model-for-small-work).
- In the editor, asking about one paragraph, table, chart, drawing or block goes to the light model. Anything with code, a long text, Start a post and a piece from an idea go to yours.
- In the chat every answer starts on the light model and moves to yours once: when it is about to write code or an article, when two changes were refused, when it claims a change it did not make, or when its key is used up.
- Each answer says which model it is by, and when the other one took over.
- What you keep, discard, allow, refuse or give a thumb counts for each kind of job (new table `ai_job_votes`, which holds no words). A kind you turn down 3 times in its last 10 goes to your model; Settings lists it with "Move back".
- The writing check can try both models together (`AI_LIGHT_MODEL`).
