"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFocusTimer, mmss } from "../../lib/focusTimer";
import { jumpToHeading, leaveSheetFor } from "../../lib/jumpTo";
import type { HeaderWidgets } from "../../lib/navigation";
import { featureIsOn } from "../../lib/siteFeatures";
import { word } from "../../lib/words";
import Sheet from "../ui/Sheet";
import { SheetMenu, type SheetAction } from "../ui/SheetMenu";
import { AppearancePanel, QuickLook } from "./AppearancePanel";
import { TimerCard } from "./HeaderTimer";

type View = "you" | "look" | "timer";
const TITLES: Record<View, string> = { you: "You", look: "Theme and accent", timer: "Focus timer" };

/** The phone's place for what a desktop keeps in the header and the footer besides reading: the look, the timer, and the ways out. */
export function YouSheet({ initials, signedIn, edit, widgets }: { initials: string; signedIn: boolean; edit: string | null; widgets: HeaderWidgets }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("you");
  const { state } = useFocusTimer();
  const go = (href: string) => leaveSheetFor(() => router.push(href));

  const looks: SheetAction[] = [
    ...(widgets.theme ? [{ id: "look", name: "Theme, motion and comfort", icon: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 0v12M8 5h4.5M8 8h6M8 11h4.5", run: () => setView("look") }] : []),
    ...(widgets.pomodoro ? [{ id: "timer", name: "Focus timer", note: mmss(state.secs), icon: "M8 3a5.5 5.5 0 1 0 0 11A5.5 5.5 0 0 0 8 3zM8 5.8v2.9l1.9 1.2M6.5 1.2h3", run: () => setView("timer") }] : []),
  ];
  const places: SheetAction[] = [
    ...(featureIsOn("newsletter") ? [{ id: "subscribe", name: "Subscribe", note: "email", icon: "M2 3.5h12v9H2zM2 4.2l6 4.6 6-4.6", run: () => leaveSheetFor(() => jumpToHeading("subscribe")) }] : []),
    { id: "feeds", name: "Feeds", note: "RSS, JSON", icon: "M3 3.5a9.5 9.5 0 0 1 9.5 9.5M3 7.5A5.5 5.5 0 0 1 8.5 13M3.6 11.8a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4z", href: "/feeds", go },
    ...(featureIsOn("guestbook") ? [{ id: "guestbook", name: word("guestbook"), icon: "M2.5 3h11v8H7l-3 2.5V11H2.5z", href: "/guestbook", go }] : []),
    ...(edit ? [{ id: "edit", name: "Edit this page", note: "only you", icon: "M10.5 2.5 13.5 5.5 6 13H3v-3zM9 4l3 3", href: edit, go }] : []),
    signedIn
      ? { id: "admin", name: "Admin", note: "only you", icon: "M2.5 2.5h11v4h-11zM2.5 9.5h11v4h-11zM5 4.5h.01M5 11.5h.01", href: "/admin", go }
      : { id: "admin", name: "Sign in", note: "the author", icon: "M9.5 2.5h4v11h-4M2.5 8h7M7 5.2 9.8 8 7 10.8", href: "/admin/login", go },
  ];

  return (
    <>
      <button type="button" className="hd-you" aria-label="You and settings" aria-haspopup="dialog" aria-expanded={open} onClick={() => (setView("you"), setOpen(true))}>
        <span className="k-av" data-initials={initials} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={TITLES[view]} view={view} onBack={view === "you" ? undefined : () => setView("you")} className={view === "timer" ? "you-sheet" : "you-sheet look-sheet"}>
        {view === "look" && <AppearancePanel />}
        {view === "timer" && <TimerCard />}
        {view === "you" && (
          <>
            {widgets.theme && <QuickLook />}
            {looks.length > 0 && <SheetMenu actions={looks} label="Look and timer" />}
            <SheetMenu actions={places} label="Elsewhere" />
          </>
        )}
      </Sheet>
    </>
  );
}
