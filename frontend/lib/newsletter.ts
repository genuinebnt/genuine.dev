import { API } from "./api";

export type SubscribeResult =
  | { kind: "check_email" }
  | { kind: "already_subscribed" }
  | { kind: "invalid" }
  /** Too many tries from this network; `retryAfter` is seconds. */
  | { kind: "rate_limited"; retryAfter: number }
  | { kind: "failed" };

/**
 * Starts a double opt-in subscription (or sends a pending address a fresh link). Never throws.
 * `website` is the honeypot field: real readers leave it empty.
 */
export async function subscribeToNewsletter(email: string, website: string, digest = false): Promise<SubscribeResult> {
  try {
    const res = await fetch(`${API}/api/newsletter/subscribe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, website, digest }),
    });
    if (res.status === 429) return { kind: "rate_limited", retryAfter: await retryAfterOf(res) };
    if (!res.ok) return { kind: "invalid" };
    const body = (await res.json()) as { status: "check_email" | "already_subscribed" };
    return { kind: body.status };
  } catch {
    return { kind: "failed" };
  }
}

/** Seconds until a refused request may be retried: the API says so in the body and in `Retry-After`. */
async function retryAfterOf(res: Response): Promise<number> {
  const body = (await res.json().catch(() => ({}))) as { retry_after_secs?: number };
  return body.retry_after_secs ?? (Number(res.headers.get("retry-after")) || 60);
}

/** The words shown under a form for a result that didn't lead to the "check your inbox" page. */
export function subscribeProblem(result: SubscribeResult): string | null {
  switch (result.kind) {
    case "already_subscribed":
      return "You're already subscribed.";
    case "invalid":
      return "Enter a valid email.";
    case "failed":
      return "Something went wrong. Try again in a moment.";
    case "check_email":
    case "rate_limited":
      return null;
  }
}

export type FollowResult =
  | { kind: "check_email" }
  | { kind: "following" }
  | { kind: "invalid" }
  | { kind: "rate_limited"; retryAfter: number }
  | { kind: "failed" };

/**
 * Follows one series: an email for each new part. A new address gets the same confirmation link as a
 * subscribe; a confirmed one follows at once. Never throws. `website` is the honeypot.
 */
export async function followSeries(email: string, series: string, website: string): Promise<FollowResult> {
  try {
    const res = await fetch(`${API}/api/newsletter/follow`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, series, website }),
    });
    if (res.status === 429) return { kind: "rate_limited", retryAfter: await retryAfterOf(res) };
    if (!res.ok) return { kind: "invalid" };
    const body = (await res.json()) as { status: "check_email" | "following" };
    return { kind: body.status };
  } catch {
    return { kind: "failed" };
  }
}

/** The words shown in the follow panel for a result that didn't lead to another page. */
export function followProblem(result: FollowResult): string | null {
  switch (result.kind) {
    case "invalid":
      return "Enter a valid email.";
    case "failed":
      return "Something went wrong. Try again in a moment.";
    case "check_email":
    case "following":
    case "rate_limited":
      return null;
  }
}

/** The page a rate-limited request lands on, counting down to when it can be tried again. */
export const slowDownPath = (retryAfter: number) => `/slow-down?retry=${retryAfter}`;

/** The page a successful subscribe lands on. */
export const checkInboxPath = (email: string) => `/newsletter/check?email=${encodeURIComponent(email)}`;

export type ConfirmResult =
  | { status: "confirmed" }
  | { status: "expired"; email: string }
  | { status: "unknown" }
  | { status: "failed" };

/** Follows a confirmation link. Called when the page opens, never from a server render, so a mail scanner that only fetches HTML confirms nothing. */
export async function confirmSubscription(token: string): Promise<ConfirmResult> {
  try {
    const res = await fetch(`${API}/api/newsletter/confirm/${encodeURIComponent(token)}`, { method: "POST" });
    return res.ok ? ((await res.json()) as ConfirmResult) : { status: "failed" };
  } catch {
    return { status: "failed" };
  }
}

export type UnsubscribeResult = "removed" | "unknown" | "failed";

export async function unsubscribeFromNewsletter(token: string): Promise<UnsubscribeResult> {
  try {
    const res = await fetch(`${API}/api/newsletter/unsubscribe/${encodeURIComponent(token)}`, { method: "POST" });
    if (res.ok) return "removed";
    return res.status === 404 ? "unknown" : "failed";
  } catch {
    return "failed";
  }
}

export type TopicsResult = "done" | "unknown" | "failed";

/** Narrows a subscription to one topic's posts, or back to every post with `"all"`. Never throws. */
export async function setNewsletterTopics(token: string, topic: string): Promise<TopicsResult> {
  try {
    const res = await fetch(
      `${API}/api/newsletter/topics/${encodeURIComponent(token)}/${encodeURIComponent(topic)}`,
      { method: "POST" },
    );
    if (res.ok) return "done";
    return res.status === 404 || res.status === 400 ? "unknown" : "failed";
  } catch {
    return "failed";
  }
}

export type DigestCadence = "weekly" | "monthly";

/** What a sign-up form can offer: the digest and how often, or `null` while the owner has it off. Never throws. */
export async function fetchDigestOffer(): Promise<DigestCadence | null> {
  try {
    const res = await fetch(`${API}/api/newsletter/options`, { cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as { digest: DigestCadence | null }).digest;
  } catch {
    return null;
  }
}

/** Switches a subscriber to the digest (`"on"`) or back to one email per post (`"off"`). Never throws. */
export async function setNewsletterDigest(token: string, mode: "on" | "off"): Promise<TopicsResult> {
  try {
    const res = await fetch(`${API}/api/newsletter/digest/${encodeURIComponent(token)}/${mode}`, { method: "POST" });
    if (res.ok) return "done";
    return res.status === 404 || res.status === 400 ? "unknown" : "failed";
  } catch {
    return "failed";
  }
}

/** One email that went out (`GET /api/newsletter/issues`), newest first. */
export type NewsletterIssue = {
  number: number;
  slug: string;
  title: string;
  reading_min: number;
  /** `YYYY-MM-DD`. */
  sent_on: string;
};

/** The archive of sent emails; empty when the API is unreachable, like the other listings. */
export async function fetchNewsletterIssues(): Promise<NewsletterIssue[]> {
  try {
    const res = await fetch(`${API}/api/newsletter/issues`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as NewsletterIssue[];
  } catch {
    return [];
  }
}

/** "Oct 27", the archive card's date. */
export function issueDay(sentOn: string): string {
  return new Date(`${sentOn}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
