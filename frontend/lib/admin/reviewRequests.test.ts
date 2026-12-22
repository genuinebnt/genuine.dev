import { describe, expect, it } from "vitest";
import { answerHref, closes, nextStep, requestsInWords, saidBy, standing, type ReviewRequest } from "./reviewRequests";

const now = new Date("2026-12-22T10:00:00Z");
const request = (over: Partial<ReviewRequest>): ReviewRequest => ({ token: "t", slug: "pacelc", title: "PACELC", views: 0, expires_at: "2026-12-25T10:00:00Z", comments: 0, waiting: 0, comment: null, ...over });
const comment = { id: "c", anchor: "the latency & number", body: "One region?", author: "Ana", created_at: "2026-12-22T08:00:00Z", paragraph: 4 };

describe("review requests", () => {
  it("says how each draft's review stands", () => {
    expect(standing(request({ comments: 3, waiting: 2, views: 5 }))).toBe("2 comments to answer, opened 5 times");
    expect(standing(request({ comments: 4, views: 5 }))).toBe("all 4 comments answered");
    expect(standing(request({ comments: 1, views: 5 }))).toBe("its one comment is answered");
    expect(standing(request({}))).toBe("not opened yet");
    expect(saidBy(comment, now)).toBe("Ana, 2 h ago, on paragraph 4");
    expect(saidBy({ ...comment, paragraph: null }, now)).toBe("Ana, 2 h ago");
    expect(requestsInWords([request({ waiting: 2 }), request({})])).toBe("2 open links, 2 comments waiting");
    expect(requestsInWords([request({})])).toBe("1 open link, nothing waiting");
  });

  it("offers an answer first, then more time to a link about to close", () => {
    const closing = { expires_at: "2026-12-22T11:00:00Z" };
    expect(nextStep(request({ ...closing, waiting: 1 }), now)).toBe("answer");
    expect(nextStep(request(closing), now)).toBe("extend");
    expect(nextStep(request({}), now)).toBe("open");
    expect(closes(request({}), now)).toBe("closes in 3 d");
    expect(closes(request(closing), now)).toBe("closes today");
  });

  it("links to the words the comment is about", () => {
    expect(answerHref(request({ comment }))).toBe("/admin/edit/pacelc?show=the%20latency%20%26%20number&answer=1");
  });
});
