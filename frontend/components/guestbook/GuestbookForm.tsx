"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useState } from "react";
import { leaveGuestbookNote, leaveNoteProblem } from "../../lib/guestbook";

/** Name, optional email and a note. The email is never shown; the owner uses it only to reply. */
export function GuestbookForm() {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setSending(true);
    const result = await leaveGuestbookNote({
      name: String(data.get("name")),
      email: String(data.get("email") ?? ""),
      body: String(data.get("body")),
      website: String(data.get("website") ?? ""),
    });
    setSending(false);
    setProblem(leaveNoteProblem(result));
    if (result.kind === "sent") {
      form.reset();
      setSent(true);
    }
  }

  return (
    <form className="ly-pn gb-form" onSubmit={onSubmit}>
      <div className="k-fld">
        <label htmlFor="gb-name">Name</label>
        <input {...fieldProps("name")} id="gb-name" className="k-inp" name="name" type="text" maxLength={80} placeholder="Ada" required />
      </div>
      <div className="k-fld">
        <label htmlFor="gb-email">Email · optional</label>
        <input {...fieldProps("email")} id="gb-email" className="k-inp" name="email" type="email" placeholder="you@company.com" />
        <span className="k-help">Never shown. Only so I can reply.</span>
      </div>
      <div className="k-fld">
        <label htmlFor="gb-body">Note</label>
        <textarea {...areaProps("text")} id="gb-body" className="k-inp" name="body" rows={4} maxLength={600} placeholder="What brought you here?" required />
      </div>
      <input {...fieldProps("honeypot")} className="gb-hp" name="website" type="text" tabIndex={-1} aria-hidden />
      <div className="gb-acts">
        <button className="k-btn go" type="submit" disabled={sending}>
          Send note
        </button>
        {sent && !problem && <span className="k-help ok">Thanks. It shows once I have read it.</span>}
        {problem && (
          <span className="k-help err" role="status">
            {problem}
          </span>
        )}
      </div>
    </form>
  );
}
