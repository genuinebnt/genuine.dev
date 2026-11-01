import { API } from "./api";

/**
 * Starts a double opt-in subscription. Resolves to the message to show the reader;
 * never throws. `website` is the honeypot field: real readers leave it empty.
 */
export async function subscribeToNewsletter(email: string, website: string): Promise<string> {
  try {
    const res = await fetch(`${API}/api/newsletter/subscribe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, website }),
    });
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    return res.ok ? (body.message ?? "Check your email to confirm.") : "Enter a valid email.";
  } catch {
    return "Something went wrong. Try again in a moment.";
  }
}
