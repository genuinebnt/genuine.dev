import type { FailedEmail } from "./client";

const KIND: Record<string, string> = {
  "newsletter.confirm": "Confirmation of a sign-up",
  "newsletter.welcome": "Welcome email",
  "newsletter.new_post": "New post",
  "newsletter.digest": "Digest",
  "comment.alert_confirm": "Confirmation of reply alerts",
  "comment.reply": "Reply alert",
  "owner.alert": "Notification to you",
};

/** What the email was: "New post: Queues", or only its kind when it was about nothing in particular. */
export function failedEmailTitle(email: Pick<FailedEmail, "kind" | "about">): string {
  const kind = KIND[email.kind] ?? "Email";
  return email.about ? `${kind}: ${email.about}` : kind;
}

/** Who it was for and why it did not go out. */
export function failedEmailDetail(email: Pick<FailedEmail, "to" | "reason">): string {
  const reason = email.reason ?? "The server stopped while sending it.";
  return email.to ? `To ${email.to}. ${reason}` : reason;
}
