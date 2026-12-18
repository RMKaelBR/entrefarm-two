import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as prices from "@/game-data/market/prices";
import type { Selection } from "@/game-data/market/farmgate";
import * as cash from "@/game-data/crop/crop-functions";
import * as coconut from "@/game-data/crop/coconut-functions";
import * as fruit from "@/game-data/crop/fruit-functions";
import { createProduceInventory } from "@/game-data/crop/produce-functions";
import { makeYield } from "@/game-data/yield/calculate-yield";
import type { Crop } from "@/game-data/crop/crop-types";
import { useGameStore } from "./game-state";

const state = () => useGameStore.getState();
beforeEach(() => useGameStore.setState({
  year: 1, quarter: 1, month: 1, wallet: { gold: 0, silver: 0 },
  crops: [], produceInventory: createProduceInventory(), hasActiveGame: true,
}));
afterEach(() => vi.restoreAllMocks());
function ready(kind: "rice" | "corn" | "coconut" | "fruit"): Crop {
  if (kind === "coconut") return { ...cash.createCrop(kind, "land", 1, 1), lifecycle: {
    ...coconut.newAdultCycle(), phase: "adult", stage: "ready", cycleMonth: 3,
    readyAge: 0, yieldResult: "high", fromOverflow: false,
    production: { climbingPiling: true, husking: true, hauling: true },
  } };
  if (kind === "fruit") return { ...cash.createCrop(kind, "land", 1, 1), lifecycle: {
    ...fruit.newFruitAdultCycle(), phase: "adult", stage: "ready", cycleMonth: 12,
    readyAge: 0, yieldResult: "high", production: { harvesting: true, hauling: true },
  } };
  const crop = cash.createCrop(kind, "land", 1, 1);
  const developed = { ...crop, development: { plowing: true, planting: true },
    maturity: { timeTokens: 2, timeTokensMax: 2 },
  };
  return developed.kind === "rice"
    ? { ...developed, production: { harvesting: true, hauling: true, drying: true } }
    : { ...developed, production: { picking: true, shelling: true, hauling: true, drying: true } };
}
it("accumulates two successive rice harvests of 2.3 and 0.7", () => {
  vi.spyOn(cash, "getCropYield").mockReturnValueOnce(makeYield(2, 3)).mockReturnValueOnce(makeYield(0, 7));
  for (let i = 0; i < 2; i++) {
    const crop = ready("rice");
    useGameStore.setState({ crops: [crop] });
    expect(state().collectCropProduce(crop.id)).toBe(true);
    expect(state().crops).toEqual([]);
    expect(state().produceInventory.rice).toEqual([{ year: 1, month: 1, quantity: i === 0 ? makeYield(2, 3) : makeYield(3) }]);
    const before = state();
    expect(state().collectCropProduce(crop.id)).toBe(false);
    expect(state()).toBe(before);
  }
  expect(state().produceInventory.rice).toEqual([{ year: 1, month: 1, quantity: makeYield(3) }]);
});
it.each(["rice", "corn", "coconut", "fruit"] as const)("accumulates mixed inventory when collecting %s and preserves lifecycle history", kind => {
  const quantity = makeYield(0, 7);
  if (kind === "coconut") vi.spyOn(coconut, "coconutYield").mockReturnValue(quantity);
  else if (kind === "fruit") vi.spyOn(fruit, "fruitYield").mockReturnValue(quantity);
  else vi.spyOn(cash, "getCropYield").mockReturnValue(quantity);
  const held = { ...createProduceInventory(), [kind]: [{ year: 1, month: 1, quantity: makeYield(2, 3) }], rubber: [{ year: 1, month: 1, quantity: makeYield(1, 1) }] };
  const snapshot = structuredClone(held);
  const crop = ready(kind);
  useGameStore.setState({ crops: [crop], produceInventory: held });
  expect(state().collectCropProduce(crop.id)).toBe(true);
  expect(state().produceInventory).toEqual({ ...held, [kind]: [{ year: 1, month: 1, quantity: makeYield(3) }] });
  expect(held).toEqual(snapshot);
  if (kind === "coconut" || kind === "fruit") {
    expect(state().crops[0]).toMatchObject({ id: crop.id, lifecycle: {
      stage: "resting", lastHarvest: { outcome: "collected", quantity },
    } });
  } else expect(state().crops).toEqual([]);
  const before = state();
  expect(state().collectCropProduce(crop.id)).toBe(false);
  expect(state()).toBe(before);
});

it("groups ten parcels by the collection month and preserves them on a later collection", () => {
  vi.spyOn(cash, "getCropYield").mockReturnValue(makeYield(0, 3));
  const crops = Array.from({ length: 11 }, (_, i) => ({ ...ready("rice"), id: "rice-" + i }));
  useGameStore.setState({ crops, year: 2, month: 5 });
  for (const crop of crops.slice(0, 10)) expect(state().collectCropProduce(crop.id)).toBe(true);
  useGameStore.setState({ month: 6 });
  expect(state().collectCropProduce(crops[10].id)).toBe(true);
  expect(state().produceInventory.rice).toEqual([
    { year: 2, month: 5, quantity: makeYield(3) },
    { year: 2, month: 6, quantity: makeYield(0, 3) },
  ]);
});

function stockForSale() {
  const stock = createProduceInventory();
  stock.rice = [1, 3].map(month => ({ year: 1, month, quantity: makeYield(4) }));
  stock.banana = [{ year: 1, month: 3, quantity: makeYield(1) }];
  stock.corn = [{ year: 1, month: 3, quantity: makeYield(2) }];
  useGameStore.setState({ month: 3, produceInventory: stock });
  return stock;
}

it("settles a mixed sale once, carrying silver and using oldest collections first", () => {
  const stock = stockForSale();
  useGameStore.setState({ wallet: { gold: 0, silver: 8 } });
  const before = state();
  const listener = vi.fn();
  const unsubscribe = useGameStore.subscribe(listener);
  const sold = before.sellHeldProduce({ rice: 50, banana: 1, corn: 0 }, { rice: 40, banana: 25 });
  unsubscribe();
  expect(sold).toBe(true);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(state()).toEqual({
    ...before,
    wallet: { gold: 21, silver: 0 },
    produceInventory: {
      ...stock,
      rice: [{ year: 1, month: 3, quantity: makeYield(3) }],
      banana: [{ year: 1, month: 3, quantity: makeYield(0, 9) }],
    },
  });
  expect(stock.rice).toHaveLength(2);
});

it("discards fractional silver after each separate sale", () => {
  stockForSale();
  for (let i = 0; i < 2; i++) {
    expect(state().sellHeldProduce({ banana: 1 }, { banana: 25 })).toBe(true);
  }
  expect(state().wallet).toEqual({ gold: 0, silver: 4 });
});

it("leaves the full state untouched for invalid orders and unavailable second crops", () => {
  stockForSale();
  const before = state();
  const snapshot = structuredClone(before.produceInventory);
  const invalid: Selection[] = [
    {}, { rice: 0 }, { rice: -1 }, { rice: 1.2 }, { rice: NaN },
    { rice: Number.MAX_SAFE_INTEGER + 1 }, { rice: 1, banana: 11 },
    { rice: 1, unknown: 1 } as Selection,
  ];
  for (const draft of invalid) {
    expect(state().sellHeldProduce(draft, { rice: 40, banana: 25 })).toBe(false);
    expect(state()).toBe(before);
    expect(state().produceInventory).toEqual(snapshot);
  }
});

it("rejects a missing price without selling the first crop", () => {
  stockForSale();
  const before = state();
  vi.spyOn(prices, "marketPrice").mockReturnValueOnce(40).mockReturnValueOnce(null);
  expect(before.sellHeldProduce({ rice: 5, banana: 2 }, { rice: 40, banana: 25 })).toBe(false);
  expect(state()).toBe(before);
});

it("requires a fresh review after prices change and removes depleted stock on retry", () => {
  stockForSale();
  useGameStore.setState({ month: 4, quarter: 2 });
  const before = state();
  expect(before.sellHeldProduce({ rice: 80 }, { rice: 40 })).toBe(false);
  expect(state()).toBe(before);
  expect(state().sellHeldProduce({ rice: 80 }, { rice: 30 })).toBe(true);
  expect(state().produceInventory.rice).toEqual([]);
  expect(state().wallet).toEqual({ gold: 24, silver: 0 });
});
