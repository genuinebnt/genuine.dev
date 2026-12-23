"use client";

import type { ReactNode } from "react";
import { usePhone } from "../../../lib/phone";
import Sheet from "../../ui/Sheet";
import { FestivalLayer } from "../../FestivalLayer";

/** What the picked line of a log was made of: beside the lines, or from the bottom of a phone. */
export default function PickedLine({ title, empty, onClose, children }: { title: string; /** Said while no line is picked. */ empty: string; onClose: () => void; children: ReactNode | null }) {
  const phone = usePhone();
  if (phone)
    return (
      <Sheet open={children !== null} onClose={onClose} title={title}>
        {children}
      </Sheet>
    );
  return (
    <aside className="ly-rp" data-panel="right">
      <section className="ly-pn aiu-detail" aria-label="The picked line">
        {children ?? <p>{empty}</p>}
      </section>
      <FestivalLayer />
    </aside>
  );
}
