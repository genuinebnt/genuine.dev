import { describe, expect, it } from "vitest";
import { failedEmailDetail, failedEmailTitle } from "./failedEmails";

describe("failedEmailTitle", () => {
  it("names the email and what it was about", () => {
    expect(failedEmailTitle({ kind: "newsletter.new_post", about: "Queues" })).toBe("New post: Queues");
    expect(failedEmailTitle({ kind: "newsletter.digest", about: null })).toBe("Digest");
    expect(failedEmailTitle({ kind: "something.new", about: null })).toBe("Email");
  });
});

describe("failedEmailDetail", () => {
  it("says who missed it and why", () => {
    expect(failedEmailDetail({ to: "ana@example.com", reason: "mailbox full" })).toBe("To ana@example.com. mailbox full");
  });

  it("explains an email whose last try left no reason", () => {
    expect(failedEmailDetail({ to: null, reason: null })).toBe("The server stopped while sending it.");
  });
});
