"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import { providerName } from "@/lib/admin/aiModels";
import { PRICE_SIDES, adminModelPrices, adminPutModelPrice, priceStanding, priceText, readPrice, usualPrice, type PriceSide, type PricedModel } from "@/lib/admin/prices";
import { failureWords } from "@/lib/failureWords";
import SettingField from "./SettingField";
import ErrorNote from "../../ui/ErrorNote";

const nameOf = ({ provider, model }: PricedModel) => `${provider}/${model}`;
const fieldId = (row: PricedModel, side: PriceSide) => `ai-price-${nameOf(row).replace(/[^a-z0-9-]+/gi, "-")}-${side}`;

const NOTES: Record<ReturnType<typeof priceStanding>, ReactNode> = {
  known: null,
  assumed: <p className="set-note">Its price is not in the list yet, so it counts like the dearest model of its kind. Type the real one when you know it.</p>,
  missing: (
    <ErrorNote>
      No price is known for this model, so what it uses counts as $0 and the monthly cap does not stop it. Fill in both.
    </ErrorNote>
  ),
};

/**
 * What each model in use costs (AGENT-PLAN §42). A blank field counts with the price shown in it, from the provider's list or, for a
 * model too new for it, from the dearest of its kind; the owner types another when they pay another. Saved when a field is left. `version` changes when the
 * models above may have.
 */
export function PricesPanel({ version }: { version: number }) {
  const [rows, setRows] = useState<PricedModel[] | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string | null>>({});
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    adminModelPrices().then(
      (found) => !gone && setRows(found),
      (error: unknown) => !gone && setFailure(failureWords(error, "The prices could not be loaded.")),
    );
    return () => {
      gone = true;
    };
  }, [version]);

  async function leave(row: PricedModel, side: PriceSide) {
    const id = fieldId(row, side);
    if (texts[id] === undefined) return;
    const read = readPrice(texts[id]);
    setProblems((all) => ({ ...all, [id]: read.ok ? null : read.problem }));
    if (!read.ok) return;
    const forget = () => setTexts(({ [id]: _typed, ...rest }) => rest);
    if (read.value === row.own[side]) return forget();
    const next = { ...row, own: { ...row.own, [side]: read.value } };
    setFailure(null);
    try {
      await adminPutModelPrice(next);
      setRows((all) => all?.map((other) => (nameOf(other) === nameOf(row) ? next : other)) ?? null);
      forget();
    } catch (error) {
      setFailure(failureWords(error, "That price could not be saved."));
    }
  }

  if (rows?.length === 0) return null;
  return (
    <section id="set-ai-prices" className="ly-pn set-pn" aria-label="What the models cost">
      <h5 className="ly-pnh">
        <span>What the models cost</span>
      </h5>
      <p className="set-note">In dollars for a million tokens, about 750,000 words. The monthly cap and Analytics → AI count with these. A blank one uses the price shown in it.</p>
      {rows?.map((row) => (
        <Fragment key={nameOf(row)}>
          <h6 className="set-sub-h">
            {row.model} · {providerName(row.provider)}
          </h6>
          {NOTES[priceStanding(row)]}
          {PRICE_SIDES.map((side) => {
            const id = fieldId(row, side.name);
            return (
              <SettingField key={id} id={id} label={side.label} labelFor={`${id}-input`} error={problems[id]}>
                <input
                  {...fieldProps("decimal")}
                  id={`${id}-input`}
                  className={`k-inp mono num${problems[id] ? " err" : ""}`}
                  value={texts[id] ?? priceText(row.own[side.name])}
                  placeholder={priceText(usualPrice(row, side.name)) || "Not known"}
                  onChange={(event) => setTexts({ ...texts, [id]: event.target.value })}
                  onBlur={() => void leave(row, side.name)}
                  onKeyDown={(event) => event.key === "Enter" && void leave(row, side.name)}
                />
              </SettingField>
            );
          })}
        </Fragment>
      ))}
      {failure && (
        <ErrorNote>
          {failure}
        </ErrorNote>
      )}
    </section>
  );
}
