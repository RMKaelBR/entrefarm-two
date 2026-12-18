import type { CropKind, ProduceInventory } from "../crop/crop-types";
import { isCropKind } from "../crop/crop-functions";
import { totalProduce } from "../crop/produce-functions";
import { silverToCurrency } from "../money/calculate-money";
import { yieldToTenths } from "../yield/calculate-yield";
import { marketPrice } from "./prices";

export type Selection = Partial<Record<CropKind, number>>; // tenths of a ton
export type Rates = Partial<Record<CropKind, number>>;     // silver per ton
type Line = { kind: CropKind; count: number; rate: number; exact: number };

export function quoteSale(stock: ProduceInventory, year: number, quarter: number,
                          draft: Selection, lookup = marketPrice) {
  const lines: Line[] = [];
  const rates: Rates = {};
  let total = 0; // Tenths of silver, rounded down only after summing all crops.
  for (const [kind, count] of Object.entries(draft)) {
    if (!isCropKind(kind) || typeof count !== "number" ||
        !Number.isSafeInteger(count) || count < 0) return null;
    if (count === 0) continue;
    if (count > yieldToTenths(totalProduce(stock[kind]))) return null;
    const rate = lookup(kind, year, quarter);
    if (rate === null || !Number.isSafeInteger(rate) || rate <= 0) return null;
    const exact = count * rate;
    total += exact;
    if (!Number.isSafeInteger(exact) || !Number.isSafeInteger(total)) return null;
    lines.push({ kind, count, rate, exact });
    rates[kind] = rate;
  }
  if (!lines.length) return null;
  return { lines, rates, payout: silverToCurrency(Math.floor(total / 10)) };
}
