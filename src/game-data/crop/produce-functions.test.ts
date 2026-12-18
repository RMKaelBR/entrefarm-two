import { describe, expect, it } from "vitest";
import { makeYield, tenthsToYield } from "../yield/calculate-yield";
import { addProduceToInventory, createProduceInventory, removeProduceFromInventory, totalProduce } from "./produce-functions";

const jan = { year: 1, month: 1 };
const kinds = ["rice", "corn", "coconut", "fruit", "rubber", "coffee", "cacao", "banana", "abaca"] as const;

describe("produce inventory", () => {
  it("creates a separate empty list for every crop in each inventory", () => {
    const first = createProduceInventory();
    const second = createProduceInventory();
    expect(first).toEqual(Object.fromEntries(kinds.map(kind => [kind, []])));
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    expect(new Set([...Object.values(first), ...Object.values(second)]).size).toBe(kinds.length * 2);
  });

  it.each(kinds)("adds fractions to %s without mutating holdings or incoming quantity", kind => {
    const held = { ...createProduceInventory(), rice: [{ ...jan, quantity: makeYield(1, 7) }], corn: [{ ...jan, quantity: makeYield(4) }], [kind]: [{ ...jan, quantity: makeYield(2, 3) }] };
    const snapshot = structuredClone(held);
    const incoming = makeYield(0, 7);
    const result = addProduceToInventory(held, kind, incoming, jan);
    expect(result).toEqual({ ...held, [kind]: [{ ...jan, quantity: makeYield(3) }] });
    expect(result).not.toBe(held);
    expect(result[kind]).not.toBe(held[kind]);
    expect(held).toEqual(snapshot);
    expect(incoming).toEqual(makeYield(0, 7));
  });

  it("normalizes incoming quantities and allows zero without changing totals", () => {
    const held = addProduceToInventory(createProduceInventory(), "rice", { whole: 0, tenths: 23 }, jan);
    expect(held.rice).toEqual([{ ...jan, quantity: makeYield(2, 3) }]);
    expect(addProduceToInventory(held, "rice", makeYield(0), jan)).toEqual(held);
    expect(addProduceToInventory(held, "corn", { whole: -1, tenths: 13 }, jan).corn).toEqual([{ ...jan, quantity: makeYield(0, 3) }]);
  });

  it("accumulates repeated partial collections independently for every crop", () => {
    let held = createProduceInventory();
    for (const kind of kinds) {
      for (const tenths of [3, 3, 5]) held = addProduceToInventory(held, kind, makeYield(0, tenths), jan);
    }
    for (const kind of kinds) expect(held[kind]).toEqual([{ ...jan, quantity: makeYield(1, 1) }]);
  });

  it.each([
    { whole: 0, tenths: -1 },
    { whole: NaN, tenths: 0 },
    { whole: 0, tenths: NaN },
    { whole: 1.5, tenths: 0 },
    { whole: 0, tenths: 0.5 },
    { whole: Number.MAX_SAFE_INTEGER, tenths: 0 },
    { whole: 0, tenths: Number.MAX_SAFE_INTEGER + 1 },
  ])("rejects invalid quantity %j without mutating either argument", quantity => {
    const held = { ...createProduceInventory(), rice: [{ ...jan, quantity: makeYield(2, 3) }] };
    const snapshot = structuredClone(held);
    const incoming = structuredClone(quantity);
    expect(() => addProduceToInventory(held, "rice", quantity, jan)).toThrow(RangeError);
    expect(() => removeProduceFromInventory(held, "rice", quantity)).toThrow(RangeError);
    expect(held).toEqual(snapshot);
    expect(quantity).toEqual(incoming);
  });

  it("rejects an overflowing total without mutating either argument", () => {
    const held = { ...createProduceInventory(), rubber: [{ ...jan, quantity: tenthsToYield(Number.MAX_SAFE_INTEGER) }] };
    const snapshot = structuredClone(held);
    const incoming = makeYield(0, 1);
    expect(() => addProduceToInventory(held, "rubber", incoming, jan)).toThrow(RangeError);
    expect(() => addProduceToInventory(held, "rubber", incoming, { year: 1, month: 2 })).toThrow(RangeError);
    expect(held).toEqual(snapshot);
    expect(incoming).toEqual(makeYield(0, 1));
  });
});

it("consumes January before March and preserves March's date", () => {
  const march = { year: 1, month: 3 };
  const first = addProduceToInventory(createProduceInventory(), "rice", makeYield(4), march);
  const held = addProduceToInventory(first, "rice", makeYield(4), { year: 1, month: 1 });
  const snapshot = structuredClone(held);
  expect(totalProduce(held.rice)).toEqual(makeYield(8));
  expect(removeProduceFromInventory(held, "rice", makeYield(9))).toEqual({ ok: false });
  const result = removeProduceFromInventory(held, "rice", makeYield(5));
  expect(result.ok && result.inventory.rice).toEqual([{ ...march, quantity: makeYield(3) }]);
  const all = removeProduceFromInventory(held, "rice", makeYield(8));
  expect(all.ok && all.inventory.rice).toEqual([]);
  expect(held).toEqual(snapshot);
});

it("retains 22 months of rice without limiting corn", () => {
  let held = createProduceInventory();
  for (let i = 0; i < 22; i++) {
    const date = { year: 1 + Math.floor(i / 12), month: 1 + i % 12 };
    held = addProduceToInventory(held, "rice", makeYield(1), date);
  }
  const result = addProduceToInventory(held, "corn", makeYield(2), { year: 2, month: 10 });
  expect(result.rice).toBe(held.rice);
  expect(result.rice).toHaveLength(22);
  expect(result.rice.slice(11, 13)).toEqual([
    { year: 1, month: 12, quantity: makeYield(1) },
    { year: 2, month: 1, quantity: makeYield(1) },
  ]);
  expect(totalProduce(result.corn)).toEqual(makeYield(2));
});

it("removes fractional stock across months without touching later months or other crops", () => {
  const held = {
    ...createProduceInventory(),
    rice: [1, 2, 3].map(month => ({ year: 1, month, quantity: makeYield(0, 7) })),
    corn: [{ ...jan, quantity: makeYield(2) }],
  };
  expect(removeProduceFromInventory(held, "rice", makeYield(0))).toEqual({ ok: true, inventory: held });
  const result = removeProduceFromInventory(held, "rice", { whole: 0, tenths: 11 });
  if (!result.ok) throw new Error("Expected available stock");
  expect(result.inventory.rice).toEqual([
    { year: 1, month: 2, quantity: makeYield(0, 3) },
    held.rice[2],
  ]);
  expect(result.inventory.corn).toBe(held.corn);
  expect(totalProduce(held.rice)).toEqual(makeYield(2, 1));
});
