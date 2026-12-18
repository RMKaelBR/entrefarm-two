import { expect, it } from "vitest";
import { IMPLEMENTED_CROPS } from "../crop/crop-definitions";
import { MARKET_PRICES, BULK_PRICES } from "./market-data";
import { marketPrice } from "./prices";

it("covers every crop for 20 years in both schedules", () => {
  for (const table of [MARKET_PRICES, BULK_PRICES]) {
    expect(Object.keys(table)).toHaveLength(9);
    for (const { kind } of IMPLEMENTED_CROPS) {
      expect(table[kind]).toHaveLength(20);
      for (const row of table[kind]) {
        expect(row).toHaveLength(4);
        for (const rate of row) {
          expect(Number.isSafeInteger(rate) && rate > 0).toBe(true);
        }
      }
    }
  }
});

it("uses MARKET rates and repeats the sale quarter every 20 years", () => {
  expect(BULK_PRICES.banana[0][0]).toBe(40);
  expect(marketPrice("banana", 1, 1)).toBe(25);
  expect(marketPrice("abaca", 23, 2)).toBe(200);
  expect(marketPrice("abaca", 40, 4)).toBe(300);
  expect(marketPrice("abaca", 0, 1)).toBeNull();
  expect(marketPrice("abaca", 1, 5)).toBeNull();
});
