/** One feature's month: its calls and what they cost. */
export interface FeatureSpend {
  feature: string;
  calls: number;
  cost_usd: number;
}

/** A row with its bar: the share of the month's most expensive feature, so the biggest bar is always full. */
export interface SpendBar extends FeatureSpend {
  percent: number;
}

/**
 * Spend by feature (board A10): rows ordered by cost, each bar relative to the largest. A feature with no priced calls gets
 * no bar rather than a sliver, so "free or unpriced" reads as nothing spent.
 */
export function spendBars(rows: FeatureSpend[]): SpendBar[] {
  const top = Math.max(0, ...rows.map((row) => row.cost_usd));
  return [...rows]
    .sort((a, b) => b.cost_usd - a.cost_usd || b.calls - a.calls)
    .map((row) => ({ ...row, percent: top > 0 ? Math.round((row.cost_usd / top) * 100) : 0 }));
}
