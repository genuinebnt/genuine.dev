## The owner hears when the AI budget runs out and when readers get no answers

- **Spending:** one notification when four fifths of the month's cap are spent and one when AI pauses (`infra/ai_usage/notices.rs`, looked at by the scheduler's clock). A higher cap or a new month settles it, and passing the mark again is told again. The insight card about spending stays, but no longer raises a second notification.
- **Readers' questions:** one notification when three in a row fail within a day (`infra/agent/run_notices.rs`), not another until one was answered in between. A failed run of the owner's is told as before.
- All three follow the "jobs" routing in Settings → Notifications (plan §71.4).
