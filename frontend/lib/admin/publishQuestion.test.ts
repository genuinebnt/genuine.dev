import { describe, expect, it } from "vitest";
import { publishQuestion } from "./publishQuestion";

const nobody = { readers: 0, digest_readers: 0, emailed_before: 0, switched_off: 0 };
const post = (title: string) => ({ title, kind: "post" });

describe("publishQuestion", () => {
  it("names how many readers hear about several posts, and who waits for the digest", () => {
    const question = publishQuestion([post("A"), post("B")], { ...nobody, readers: 212, digest_readers: 100 });
    expect(question.title).toBe("Publish 2 posts?");
    expect(question.body).toBe("They go live now. 212 readers are emailed about them. 100 readers get them in the next digest.");
    expect(question.confirmLabel).toBe("Publish and email 212");
    expect(question.emailSwitch?.confirmLabelOff).toBe("Publish without email");
    expect(question.emailSwitch?.bodyOff).toBe("They go live now. Nobody is emailed about them. 100 readers get them in the next digest.");
  });

  it("says nobody is emailed, and why, when everyone already got the post", () => {
    const question = publishQuestion([post("A")], { ...nobody, emailed_before: 3 });
    expect(question.body).toBe("It goes live now. Nobody is emailed: everyone it goes to already got this post.");
    expect(question.emailSwitch).toBeUndefined();
  });

  it("blames the post's own switch when that is what stops the email", () => {
    expect(publishQuestion([post("A")], { ...nobody, switched_off: 1 }).body).toContain("switch is off");
  });

  it("does not speak of email for a wiki page", () => {
    expect(publishQuestion([{ title: "Atomics", kind: "wiki" }], nobody).body).toBe("It goes live now.");
  });

  it("still offers to leave readers alone when the count could not be read", () => {
    const question = publishQuestion([post("A")], null);
    expect(question.body).toContain("could not be read");
    expect(question.emailSwitch).toBeDefined();
  });
});
