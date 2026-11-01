"use client";

import { useEffect } from "react";
import { recordAskedQuestion } from "../../lib/api";

const SENT_KEY = "discover-asked";

/**
 * Counts the question on screen toward "Others asked", once per tab session:
 * changing `k` or the view re-renders the same question, and that isn't asking
 * it again. The server also counts a visitor once a day.
 */
export function CountQuestion({ question, nearest }: { question: string; nearest: string }) {
  useEffect(() => {
    const key = question.trim().toLowerCase();
    let sent: string[] = [];
    try {
      sent = JSON.parse(sessionStorage.getItem(SENT_KEY) ?? "[]");
    } catch {
      // Storage blocked or malformed: count anyway, the server dedupes per day.
    }
    if (sent.includes(key)) return;
    recordAskedQuestion(question, nearest);
    try {
      sessionStorage.setItem(SENT_KEY, JSON.stringify([...sent, key]));
    } catch {
      // Not remembering only costs a duplicate the server already ignores.
    }
  }, [question, nearest]);
  return null;
}
