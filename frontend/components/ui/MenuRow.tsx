import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { KeyHint } from "../KeyHint";
import { MENU_ICONS, type MenuIconName } from "./menuIcons";

/** What stands before a row's name: a line drawing, a letter or two ("H2", "¶"), or a dot of colour. */
type Mark = { icon?: MenuIconName; glyph?: string; /** The colour of a glyph. */ tone?: string; swatch?: string | null };

export type MenuFaceProps = Mark & {
  children: ReactNode;
  /** What it is set to, how much there is of it, or what it leaves you with. */
  note?: ReactNode;
  /** The key that does the same. */
  keys?: string;
};

/** The inside of a menu's row. A row that is a link wraps this in its own `.k-mi`. */
export function MenuFace({ icon, glyph, tone, swatch, children, note, keys }: MenuFaceProps) {
  return (
    <>
      {icon && (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={MENU_ICONS[icon]} />
        </svg>
      )}
      {glyph && (
        <i aria-hidden="true" style={tone ? ({ "--c": tone } as CSSProperties) : undefined}>
          {glyph}
        </i>
      )}
      {swatch && <i className="dot" aria-hidden="true" style={{ "--c": swatch } as CSSProperties} />}
      <span>{children}</span>
      {note !== undefined && note !== null && <small>{note}</small>}
      {keys && <KeyHint>{keys}</KeyHint>}
    </>
  );
}

/**
 * A row of any small menu: its mark, its name, and one note or key at the end. The look is `.k-mi` (`styles/_menu.scss`), the same in a
 * dropdown, a right-click menu and a phone's sheet. Rows of different kinds are split by `MenuDivider`; what destroys goes last, `bad`.
 */
export function MenuRow({ icon, glyph, tone, swatch, note, keys, bad, className, children, ...button }: MenuFaceProps & { bad?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" role="menuitem" className={["k-mi", bad && "bad", className].filter(Boolean).join(" ")} {...button}>
      <MenuFace icon={icon} glyph={glyph} tone={tone} swatch={swatch} note={note} keys={keys}>
        {children}
      </MenuFace>
    </button>
  );
}

/** A thin line between two groups of rows. It draws nothing at an end of the menu or beside another one, so a group may be empty. */
export function MenuDivider() {
  return <hr className="k-mi-line" />;
}

/** The name of the group of rows under it. */
export function MenuGroup({ children }: { children: ReactNode }) {
  return <div className="k-mi-group">{children}</div>;
}
