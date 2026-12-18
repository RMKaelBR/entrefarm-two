import type { CropKind } from "../crop/crop-types";
import { MARKET_PRICES } from "./market-data";

export function marketPrice(kind: CropKind, year: number, quarter: number): number | null {
  if (!Number.isSafeInteger(year) || year < 1 ||
      !Number.isInteger(quarter) || quarter < 1 || quarter > 4) return null;
  const yearIndex = (year - 1) % 20;
  const price = MARKET_PRICES[kind]?.[yearIndex]?.[quarter - 1];
  return price !== undefined && Number.isSafeInteger(price) && price > 0 ? price : null;
}
