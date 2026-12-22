import type { ReactNode } from "react";

/** The part of a row that opens and closes. Closed, it takes no room and nothing inside can be reached. */
export function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  return (
    <div className="xt-fold" id={id} data-open={open ? "" : undefined} inert={!open}>
      <div>{children}</div>
    </div>
  );
}
