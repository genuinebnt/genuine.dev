"use client";

import Link from "next/link";
import { useState } from "react";
import Sheet from "../../ui/Sheet";
import LineIcon from "../../ui/LineIcon";
import { MenuFace, MenuRow } from "../../ui/MenuRow";
import { moveInMenu } from "../../ui/menuFocus";
import type { MenuIconName } from "../../ui/menuIcons";

/** One thing a row can do: run it here, or go to `href`. */
export type RowAction = { label: string; icon: MenuIconName; danger?: boolean; disabled?: boolean } & ({ run: () => void } | { href: string });

/** A phone row's "⋯": what can be done with it, in a bottom sheet named after it. */
export default function PhoneRowMenu({ title, actions }: { title: string; actions: RowAction[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="lb-ph-more" aria-label={`Actions for ${title}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <LineIcon name="more" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div role="menu" aria-label={`Actions for ${title}`} onKeyDown={moveInMenu}>
          {actions.map((action) =>
            "href" in action ? (
              <Link key={action.label} className="k-mi" role="menuitem" href={action.href}>
                <MenuFace icon={action.icon}>{action.label}</MenuFace>
              </Link>
            ) : (
              <MenuRow
                key={action.label}
                icon={action.icon}
                bad={action.danger}
                disabled={action.disabled}
                onClick={() => {
                  setOpen(false);
                  action.run();
                }}
              >
                {action.label}
              </MenuRow>
            ),
          )}
        </div>
      </Sheet>
    </>
  );
}
