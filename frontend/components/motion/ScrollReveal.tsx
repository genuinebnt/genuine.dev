"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { LATE_CONTENT_MS, REVEAL_BLOCKS, REVEAL_NEVER, startsBelowFold } from "../../lib/reveal";
import { DURATION_MS, EASING } from "../../lib/motionTokens";
import { motionIsReduced, motionScale } from "../../lib/motion";

type Held = { arrival: Animation; inside: Animation[] };

/** Holds `block` unseen, with everything that would play inside it stopped at its first frame. */
function hold(block: HTMLElement): Held {
  // Loops are left running: there is nothing of theirs to miss.
  const inside = block.getAnimations({ subtree: true }).filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
  const arrival = block.animate([{ opacity: 0, transform: "translateY(12px)" }, {}], {
    duration: DURATION_MS.slow * motionScale(),
    easing: EASING.standard,
    fill: "both",
  });
  [arrival, ...inside].forEach((animation) => {
    animation.pause();
    animation.currentTime = 0;
  });
  return { arrival, inside };
}

function release({ arrival, inside }: Held) {
  inside.forEach((animation) => animation.play());
  arrival.play();
  // Drop the fill afterwards, so the block is not left as its own stacking context.
  arrival.finished.then(() => arrival.cancel()).catch(() => {});
}

/** Holds back the blocks below the fold of each newly opened page and lets them in as they are reached. */
export default function ScrollReveal() {
  const pathname = usePathname();
  const wentBack = useRef(false);

  useEffect(() => {
    const onPop = () => {
      wentBack.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const back = wentBack.current;
    wentBack.current = false;
    const main = document.getElementById("main");
    if (back || motionIsReduced() || !main || main.classList.contains("editor-fullbleed")) return;

    const waiting = new Map<Element, Held>();
    const seen = new WeakSet<Element>();
    const reached = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          const held = waiting.get(entry.target);
          if (!entry.isIntersecting || !held) return;
          waiting.delete(entry.target);
          reached.unobserve(entry.target);
          release(held);
        }),
      { rootMargin: "0px 0px -24px 0px" },
    );
    const holdBack = () =>
      main.querySelectorAll<HTMLElement>(REVEAL_BLOCKS).forEach((block) => {
        if (seen.has(block) || block.closest(REVEAL_NEVER)) return;
        for (let outer = block.parentElement; outer && outer !== main; outer = outer.parentElement) if (waiting.has(outer)) return;
        if (!startsBelowFold(block.getBoundingClientRect(), window.innerHeight)) return;
        seen.add(block);
        waiting.set(block, hold(block));
        reached.observe(block);
      });

    holdBack();
    const arrivals = new MutationObserver(holdBack);
    arrivals.observe(main, { childList: true, subtree: true });
    const settled = window.setTimeout(() => arrivals.disconnect(), LATE_CONTENT_MS);
    return () => {
      reached.disconnect();
      arrivals.disconnect();
      window.clearTimeout(settled);
      waiting.forEach(release);
    };
  }, [pathname]);

  return null;
}
