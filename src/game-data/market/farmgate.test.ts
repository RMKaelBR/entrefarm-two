import { expect, it } from "vitest";
import { createProduceInventory } from "../crop/produce-functions";
import { makeYield } from "../yield/calculate-yield";
import { quoteSale } from "./farmgate";

it("keeps fractions until the final payout", () => {
  const group = { year: 1, month: 1, quantity: makeYield(1) };
  const stock = { ...createProduceInventory(), banana: [group], rice: [group] };
  const quote = quoteSale(stock, 1, 1, { banana: 1, rice: 1 }, () => 25);
  expect(quote?.lines.map(row => row.exact)).toEqual([25, 25]);
  expect(quote?.payout).toEqual({ gold: 0, silver: 5 });
});

it.each([
  [1, 4, 14], [3, 2, 10], [20, 4, 15], [21, 1, 16], [41, 1, 16],
])("quotes half a ton of Abaca in year %i Q%i at %i gold", (year, quarter, gold) => {
  const stock = createProduceInventory();
  stock.abaca = [{ year, month: quarter * 3, quantity: makeYield(0, 5) }];
  expect(quoteSale(stock, year, quarter, { abaca: 5 })?.payout).toEqual({ gold, silver: 0 });
});

it("quotes Banana in tenths without rounding up fractional silver", () => {
  const stock = createProduceInventory();
  stock.banana = [{ year: 1, month: 1, quantity: makeYield(1) }];
  const partial = quoteSale(stock, 1, 1, { banana: 1, rice: 0 });
  expect(partial?.lines).toEqual([{ kind: "banana", count: 1, rate: 25, exact: 25 }]);
  expect(partial?.payout).toEqual({ gold: 0, silver: 2 });
  expect(quoteSale(stock, 1, 1, { banana: 2 })?.payout).toEqual({ gold: 0, silver: 5 });
});

it("rejects unsafe proceeds even when the quantity is valid", () => {
  const stock = createProduceInventory();
  stock.rice = [{ year: 1, month: 1, quantity: makeYield(1) }];
  expect(quoteSale(stock, 1, 1, { rice: 2 }, () => Number.MAX_SAFE_INTEGER)).toBeNull();
});
