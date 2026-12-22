"use client";

import { useEffect, useState } from "react";
import { topicLooks, type TopicLooks } from "../components/home/topics";
import { fetchTopics } from "./topic";

let cachedLooks: Promise<TopicLooks> | null = null;

/** Every topic's name and colour, fetched once per page load; empty until it arrives or when the API is down. */
export function useTopicLooks(): TopicLooks {
  const [looks, setLooks] = useState<TopicLooks>({});
  useEffect(() => {
    let live = true;
    void (cachedLooks ??= fetchTopics().then(topicLooks, () => ({}))).then((value) => live && setLooks(value));
    return () => {
      live = false;
    };
  }, []);
  return looks;
}
