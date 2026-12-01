import { expect, it } from "vitest";
import { abacaNextReadyMonth, matureAbacaIfReady, prepareAbacaMaintenance, tickAbaca, tickAbacaAdult } from "./abaca-functions";
import { createCrop } from "./crop-functions";
import type { AbacaCrop } from "./crop-types";
import { newLongTermYoung, youngBonusChance } from "./long-term-crop-functions";

const youngCrop = (): AbacaCrop => ({
  ...createCrop("abaca", "land", 1, 1),
  lifecycle: newLongTermYoung(),
});
const noDraw = () => { throw new Error("Unexpected random draw"); };

it.each([[false, 24, 7, 0], [true, 18, 5, 2]])(
  "matures with full care %s on arrival in young Month %i",
  (fund, maturationMonth, regularTokens, bonusTokens) => {
    let crop = youngCrop();
    for (let month = 1; month < maturationMonth; month++) {
      expect(crop.lifecycle).toMatchObject({ phase: "young", cropMonth: month });
      if (fund && month % 6 === 1) crop = prepareAbacaMaintenance(crop, "all")!.crop;
      if (month < maturationMonth - 1) crop = tickAbaca(crop, noDraw);
    }
    expect(crop.lifecycle).toMatchObject({ regularTokens, bonusTokens, payments: fund ? expect.any(Array) : [] });
    if (fund && crop.lifecycle.phase === "young") expect(crop.lifecycle.payments).toHaveLength(11);
    expect(tickAbaca(crop, noDraw).lifecycle).toEqual({
      phase: "adult", adultMonth: 1, progress: 0, harvest: null,
    });
  },
);

it.each([true, false])("resolves mixed funding and resets care (bonus %s)", bonus => {
  const chance = 8.65 / 11;
  let crop = youngCrop();
  for (let month = 1; month < 6; month++) {
    if (month === 1 || month === 3) crop = prepareAbacaMaintenance(crop)!.crop;
    if (month === 5) {
      const bulk = prepareAbacaMaintenance(crop, "all")!;
      expect(bulk.cost).toEqual({ gold: 9, silver: 0 });
      crop = bulk.crop;
    }
    crop = tickAbaca(crop, noDraw);
  }
  const life = crop.lifecycle;
  if (life.phase !== "young") throw new Error("Expected young abaca");
  expect(life.payments).toEqual([
    { month: 1, weightHundredths: 100 }, { month: 3, weightHundredths: 90 },
    ...Array.from({ length: 9 }, () => ({ month: 5, weightHundredths: 75 })),
  ]);
  expect(youngBonusChance(life, 11)).toBeCloseTo(chance);
  expect(tickAbaca(crop, () => chance + (bonus ? -0.001 : 0.001)).lifecycle).toEqual({
    phase: "young", cropMonth: 7, regularTokens: 2, bonusTokens: bonus ? 1 : 0, payments: [],
  });
});

it.each([[0, [6, 12, 18]], [1, [3, 9, 15]]] as const)(
  "carries %i surplus tokens and keeps the six-month cadence",
  (surplus, expected) => {
    let life = matureAbacaIfReady({
      ...newLongTermYoung(), regularTokens: 7, bonusTokens: 1 + surplus,
      payments: [{ month: 1, weightHundredths: 100 }],
    });
    expect(life).toEqual({ phase: "adult", adultMonth: 1, progress: surplus, harvest: null });
    if (life.phase !== "adult") throw new Error("Expected adult abaca");
    const readiness = [];
    for (let month = 2; month <= expected[2]; month++) {
      expect(abacaNextReadyMonth(life)).toBe(expected[readiness.length]);
      life = tickAbacaAdult(life);
      if (life.harvest?.stage === "ready" && life.harvest.readyAt === month) readiness.push(month);
    }
    expect(readiness).toEqual(expected);
  },
);
