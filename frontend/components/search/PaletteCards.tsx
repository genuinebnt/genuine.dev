"use client";

import type { CSSProperties } from "react";
import { useLongPress } from "../../hooks/useLongPress";
import type { CardId, PaletteCard } from "../../lib/search/cards";
import { FestivalLayer } from "../FestivalLayer";
import { Icon, type PaletteIcon } from "./icons";

const LOOK: Record<CardId, { icon: PaletteIcon; tone: string }> = {
  next: { icon: "calendar", tone: "--warn" },
  readers: { icon: "eye", tone: "--grn" },
  waiting: { icon: "inbox", tone: "--vio" },
  continue: { icon: "book", tone: "--acc" },
  newest: { icon: "doc", tone: "--fnc" },
};

type Handlers = { onSelect: (index: number) => void; onOpen: (card: PaletteCard) => void; onActions: (index: number) => void };

/** The live facts over the rows. ← and → go between them while nothing is typed; ⌘K, or a press held on one, can hide it. */
export function PaletteCards({ cards, selected, phone, ...handlers }: { cards: PaletteCard[]; selected: number | null; phone: boolean } & Handlers) {
  return (
    <ul className="sp-now" aria-label="Now">
      {cards.map((card, index) => (
        <Card key={card.id} card={card} index={index} on={index === selected} phone={phone} {...handlers} />
      ))}
    </ul>
  );
}

function Card({ card, index, on, phone, onSelect, onOpen, onActions }: { card: PaletteCard; index: number; on: boolean; phone: boolean } & Handlers) {
  const { icon, tone } = LOOK[card.id];
  const hold = useLongPress(() => onActions(index));
  return (
    <li>
      <button type="button" id={`sp-fact-${index}`} tabIndex={-1} className={`sp-fact${on ? " on" : ""}`} style={{ "--c": `var(${tone})` } as CSSProperties} onMouseMove={() => !on && onSelect(index)} {...(phone ? hold : {})} onClick={() => onOpen(card)}>
        <small>
          <Icon name={icon} />
          {card.label}
        </small>
        <b>{card.title}</b>
        <span>{card.sub}</span>
        {card.percent !== undefined && (
          <i className="sp-now-bar" aria-hidden="true">
            <i style={{ inlineSize: `${card.percent}%` }} />
          </i>
        )}
        <FestivalLayer behind />
      </button>
    </li>
  );
}
