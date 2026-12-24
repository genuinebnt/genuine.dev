import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";
import type { ShortcutHint } from "../../lib/shortcuts";
import { Tip } from "./Tip";

type Common = { label: string; hint?: ShortcutHint; /** The label says what is set, so a press shows it again with the new words. */ saysState?: boolean; size?: "lg" | "md" | "sm"; open?: boolean; children: ReactNode; className?: string };
type AsButton = Common & { href?: undefined; onClick: MouseEventHandler<HTMLButtonElement>; type?: "button" | "submit" };
type AsLink = Common & { href: string; onClick?: undefined };

/**
 * A square control that holds only an icon (M226). The label is required: it is the tooltip, the shortcut
 * hint and the accessible name in one, so an icon button can never be shipped unnamed. Three drawn sizes: `lg` 34px
 * (the header), `md` 32px (a card's refresh, board 23) and `sm` 26px (board 27); a touch screen gets a 44px hit area around the same look.
 */
export default function IconButton(props: AsButton | AsLink) {
  const { label, hint, saysState, size = "lg", open, children, className } = props;
  const classes = ["hd-ib", size === "md" ? "md" : "", size === "sm" ? "sm" : "", open ? "is-open" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <Tip label={label} hint={hint} saysState={saysState}>
      {props.href !== undefined ? (
        <Link className={classes} href={props.href}>
          {children}
        </Link>
      ) : (
        <button className={classes} type={props.type ?? "button"} onClick={props.onClick} aria-expanded={open}>
          {children}
        </button>
      )}
    </Tip>
  );
}
