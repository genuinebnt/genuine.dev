import { useCallback } from "react";
import { useConfirm } from "../components/ui/ConfirmDialog";
import { adminPublishAudience } from "../lib/admin/client";
import { publishQuestion } from "../lib/admin/publishQuestion";

/** Asks before documents go live, naming who is emailed. Resolves to the owner's answer, or `null` when they stay put. */
export function useAskPublish() {
  const confirm = useConfirm();
  return useCallback(
    async (items: { slug: string; title: string; kind: string }[]): Promise<{ email: boolean } | null> => {
      const slugs = items.filter((item) => item.kind === "post").map((item) => item.slug);
      const audience = slugs.length > 0 ? await adminPublishAudience(slugs).catch(() => null) : null;
      const { emailSwitch, ...question } = publishQuestion(items, audience);
      let email = true;
      const yes = await confirm({ ...question, option: emailSwitch && { ...emailSwitch, on: true, onChange: (on) => (email = on) } });
      return yes ? { email } : null;
    },
    [confirm],
  );
}
