import type { Audience } from "./client";

export interface PublishQuestion {
  title: string;
  body: string;
  confirmLabel: string;
  /** Present when somebody would be emailed: the switch that publishes without telling them. */
  emailSwitch?: { label: string; confirmLabelOff: string; bodyOff: string };
}

const readers = (count: number) => `${count.toLocaleString("en")} reader${count === 1 ? "" : "s"}`;

/** Why a publish that could have emailed people will not, or "" when there is nothing worth saying. */
function whyNobody(audience: Audience, posts: number): string {
  if (audience.switched_off > 0 && audience.switched_off === posts) return posts === 1 ? "its “Email subscribers” switch is off" : "their “Email subscribers” switches are off";
  if (audience.emailed_before > 0) return posts === 1 ? "everyone it goes to already got this post" : "everyone they go to already got these posts";
  return "";
}

/**
 * The question asked before documents go live from a list (AdminTools board, section 9): what happens now, and who is
 * told. `audience` is `null` when the count could not be read, which is said rather than guessed at.
 */
export function publishQuestion(items: { title: string; kind: string }[], audience: Audience | null): PublishQuestion {
  const one = items.length === 1;
  const posts = items.filter((item) => item.kind === "post").length;
  const title = one ? `Publish “${items[0].title}”?` : `Publish ${items.length} ${posts === items.length ? "posts" : "documents"}?`;
  const live = one ? "It goes live now." : "They go live now.";
  if (posts === 0) return { title, body: live, confirmLabel: "Publish" };

  const them = posts === 1 ? "it" : "them";
  const digest = audience?.digest_readers ? ` ${readers(audience.digest_readers)} get${audience.digest_readers === 1 ? "s" : ""} ${them} in the next digest.` : "";
  const emailSwitch = {
    label: posts === 1 ? "Email readers about this post" : "Email readers about these posts",
    confirmLabelOff: "Publish without email",
    bodyOff: `${live} Nobody is emailed about ${them}.${digest}`,
  };
  if (!audience) {
    return { title, body: `${live} The number of readers who will be emailed could not be read.`, confirmLabel: "Publish and email", emailSwitch };
  }
  if (audience.readers === 0) {
    const why = whyNobody(audience, posts);
    return { title, body: `${live} Nobody is emailed${why ? `: ${why}` : ""}.${digest}`, confirmLabel: "Publish" };
  }
  return {
    title,
    body: `${live} ${readers(audience.readers)} ${audience.readers === 1 ? "is" : "are"} emailed about ${them}.${digest}`,
    confirmLabel: `Publish and email ${audience.readers.toLocaleString("en")}`,
    emailSwitch,
  };
}
