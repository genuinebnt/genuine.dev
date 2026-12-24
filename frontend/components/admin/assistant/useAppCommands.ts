"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { actionCommands } from "../../../lib/actions/registry";
import { appCommands, chatCommands } from "../../../lib/agent/appCommands";
import type { Command } from "../../../lib/agent/composer";
import { getSearchIndex } from "../../../lib/api";
import { deriveTopic } from "../../../lib/topic";
import { useSavedPosts } from "../../../lib/savedPosts";
import type { paletteCommands } from "../../../lib/search/commands";
import { useSettingsFacts } from "../../../lib/search/useSettingsFacts";
import { useSiteShape } from "../../../lib/search/useSiteShape";
import { useRunAction } from "../../../lib/useRunAction";

const AGENT = { actions: [], ask: () => undefined, open: () => undefined };

/**
 * What the app can do, as `/` commands: the chat's own actions, and everything ⌘K offers here. Read when `open` turns true, so an
 * action that cannot run at that moment is not offered. The list ⌘K is made of arrives with the first `/`, not with the page.
 */
export function useAppCommands(open: boolean): { chat: Command[]; app: Command[] } {
  const pathname = usePathname();
  const router = useRouter();
  const run = useRunAction();
  const { navigation, summary } = useSiteShape(open);
  const settingsFacts = useSettingsFacts(open, true);
  const saved = useSavedPosts();
  const [make, setMake] = useState<{ list: typeof paletteCommands } | null>(null);
  const [topics, setTopics] = useState<string[]>([]);

  useEffect(() => {
    if (!open || make) return;
    void import("../../../lib/search/commands").then(({ paletteCommands: list }) => setMake({ list }), () => undefined);
    getSearchIndex().then(({ documents }) => setTopics([...new Set(documents.map(({ topic, tags }) => deriveTopic({ topic: topic ?? undefined, tags })).filter(Boolean))].sort()), () => undefined);
  }, [open, make]);

  return useMemo(() => {
    if (!open) return { chat: [], app: [] };
    const actions = actionCommands();
    return {
      chat: chatCommands(actions),
      app: make ? appCommands(make.list({ signedIn: true, pathname, topics, run, navigate: (href) => router.push(href), agent: AGENT, navigation, summary, saved, settingsFacts, actions })) : [],
    };
  }, [open, make, pathname, topics, run, router, navigation, summary, saved, settingsFacts]);
}
