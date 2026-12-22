"use client";

import Link from "next/link";
import { useState } from "react";
import Sheet from "../../ui/Sheet";

/** One thing a row can do: run it here, or go to `href`. */
export type RowAction = { label: string; danger?: boolean; disabled?: boolean } & ({ run: () => void } | { href: string });

/** A phone row's "⋯": what can be done with it, in a bottom sheet named after it. */
export default function PhoneRowMenu({ title, actions }: { title: string; actions: RowAction[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="lb-ph-more" aria-label={`Actions for ${title}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        ⋯
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="lb-ph-acts">
          {actions.map((action) =>
            "href" in action ? (
              <Link key={action.label} className="k-btn" href={action.href}>
                {action.label}
              </Link>
            ) : (
              <button
                key={action.label}
                type="button"
                className={action.danger ? "k-btn lb-ph-danger" : "k-btn"}
                disabled={action.disabled}
                onClick={() => {
                  setOpen(false);
                  action.run();
                }}
              >
                {action.label}
              </button>
            ),
          )}
        </div>
      </Sheet>
    </>
  );
}
