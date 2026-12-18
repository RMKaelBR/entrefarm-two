import { beforeEach, expect, it } from "vitest";
import { abacaNextReadyMonth, tickAbacaAdult } from "@/game-data/crop/abaca-functions";
import type { AbacaAdult, AbacaCrop } from "@/game-data/crop/crop-types";
import { newLongTermYoung } from "@/game-data/crop/long-term-crop-functions";
import { createProduceInventory, totalProduce } from "@/game-data/crop/produce-functions";
import { createLand } from "@/game-data/land/land-functions";
import { createLoan } from "@/game-data/loan/loan-functions";
import { gold } from "@/game-data/money/calculate-money";
import { makeYield } from "@/game-data/yield/calculate-yield";
import { useGameStore } from "./game-state";

const state = useGameStore.getState;
const update = useGameStore.setState;
const tasks = ["cutting", "tuxying", "drying", "hauling"] as const;
const costs = [1, 4, 1, 2];

function abaca(): AbacaCrop {
  const crop = state().crops[0];
  if (crop?.kind !== "abaca") throw new Error("Expected abaca");
  return crop;
}

function adult(): AbacaAdult {
  const life = abaca().lifecycle;
  if (life.phase !== "adult") throw new Error("Expected adult abaca");
  return life;
}

function start() {
  expect(state().startCropPlanting("abaca", state().lands[0].id)).toBe(true);
  return abaca().id;
}

function ready() {
  const id = start();
  let lifecycle: AbacaAdult = { phase: "adult", adultMonth: 1, progress: 0, harvest: null };
  for (let i = 1; i < 6; i++) lifecycle = tickAbacaAdult(lifecycle);
  update({ crops: [{ ...abaca(), lifecycle }] });
  return id;
}

function reject(action: () => boolean) {
  const before = state();
  expect(action()).toBe(false);
  expect(state()).toBe(before);
}

beforeEach(() => update({
  year: 1, month: 1, quarter: 1, wallet: { gold: 100, silver: 9 },
  lands: [createLand("foothills"), createLand("plains")], crops: [], cropPlantingHistory: [],
  produceInventory: createProduceInventory(), children: [], loans: [], hasActiveGame: true,
}));

it("harvests Abaca on A1 with the starting wallet in a standard new game", () => {
  state().startNewGame();
  const foothills = state().lands.find((land) => land.coordinate === "A1")!;
  expect(state().startCropPlanting("abaca", foothills.id)).toBe(true);
  const id = abaca().id;

  for (const task of ["siteClearing", "seedlingHauling", "planting"] as const) {
    expect(state().fundCropDevelopment(id, task)).toBe(true);
    if (task !== "planting") state().advanceWorldTime();
  }

  for (let elapsed = 0; elapsed < 36; elapsed += 1) {
    const life = abaca().lifecycle;
    if (life.phase === "adult" && life.harvest?.stage === "ready") break;
    for (const child of state().children) {
      if (child.tuitionDecision === "pending") state().optOutChildEducation(child.id);
    }
    state().advanceWorldTime();
  }

  expect(adult().harvest?.stage).toBe("ready");
  for (const task of tasks) expect(state().fundCropProduction(id, task)).toBe(true);
  expect(totalProduce(state().produceInventory.abaca)).toEqual(makeYield(0, 5));
  expect(state().wallet).toEqual(gold(3));
});

it("charges for seedlings and separate preparation across months on owned Foothills", () => {
  const lands = state().lands;
  reject(() => state().startCropPlanting("abaca", lands[1].id));
  reject(() => state().startCropPlanting("abaca", createLand("foothills").id));
  update({ wallet: { gold: 4, silver: 99 } });
  reject(() => state().startCropPlanting("abaca", lands[0].id));
  update({ wallet: { gold: 100, silver: 9 } });
  const id = start();
  expect(state().wallet).toEqual({ gold: 95, silver: 9 });
  reject(() => state().startCropPlanting("abaca", lands[0].id));
  reject(() => state().fundCropDevelopment("missing", "planting"));
  reject(() => state().fundCropDevelopment(id, "plowing"));
  for (const [task, cost] of [["siteClearing", 1], ["seedlingHauling", 2], ["planting", 1]] as const) {
    const wallet = state().wallet;
    update({ wallet: { gold: cost - 1, silver: 99 } });
    reject(() => state().fundCropDevelopment(id, task));
    update({ wallet });
    expect(state().fundCropDevelopment(id, task)).toBe(true);
    expect(state().wallet).toEqual({ gold: wallet.gold - cost, silver: 9 });
    reject(() => state().fundCropDevelopment(id, task));
    if (task !== "planting") state().advanceWorldTime();
  }
  expect(state().month).toBe(3);
  expect(abaca().lifecycle).toEqual(newLongTermYoung());
  expect(state().lands).toBe(lands);
});

it("funds the remaining young slots atomically at their current weight", () => {
  const id = start();
  reject(() => state().fundAllAbacaMaintenance("missing"));
  reject(() => state().fundAllAbacaMaintenance(id));
  update({ crops: [{ ...abaca(), lifecycle: { ...newLongTermYoung(), cropMonth: 3 } }] });
  expect(state().fundCropMaintenance(id)).toBe(true);
  state().advanceWorldTime();
  state().advanceWorldTime();
  update({ wallet: { gold: 9, silver: 99 } });
  reject(() => state().fundAllAbacaMaintenance(id));
  update({ wallet: { gold: 10, silver: 9 } });
  expect(state().fundAllAbacaMaintenance(id)).toBe(true);
  expect(state().wallet).toEqual({ gold: 0, silver: 9 });
  expect(abaca().lifecycle).toMatchObject({ payments: [
    { month: 3, weightHundredths: 90 },
    ...Array.from({ length: 10 }, () => ({ month: 5, weightHundredths: 75 })),
  ] });
  reject(() => state().fundAllAbacaMaintenance(id));
});

it.each([false, true])("locks the cutting yield and credits once on hauling (late %s)", late => {
  const id = ready();
  reject(() => state().fundCropMaintenance(id));
  reject(() => state().fundAllAbacaMaintenance(id));
  reject(() => state().fundCropProduction("missing", "cutting"));
  if (late) state().advanceWorldTime();
  const quantity = makeYield(0, late ? 4 : 5);
  update({ produceInventory: { ...state().produceInventory, abaca: [{ year: state().year, month: state().month, quantity: makeYield(0, 7) }] } });
  const held = state().produceInventory;
  const cuttingMonth = late ? 7 : 6;
  for (const [index, task] of tasks.entries()) {
    const cost = costs[index];
    reject(() => state().collectCropProduce(id));
    for (const other of tasks.filter(item => item !== task)) reject(() => state().fundCropProduction(id, other));
    update({ wallet: { gold: cost - 1, silver: 99 } });
    reject(() => state().fundCropProduction(id, task));
    update({ wallet: gold(cost) });
    expect(state().fundCropProduction(id, task)).toBe(true);
    expect(state().wallet).toEqual(gold(0));
    reject(() => state().fundCropProduction(id, task));
    if (task !== "hauling") {
      expect(adult().harvest).toMatchObject({ quantity, expiresAt: cuttingMonth + (task === "drying" ? 2 : 1) });
      expect(state().produceInventory).toBe(held);
    }
    if (late && task === "drying") state().advanceWorldTime();
  }
  expect(totalProduce(state().produceInventory.abaca)).toEqual(makeYield(1, late ? 1 : 2));
  expect(adult().harvest).toBeNull();
  reject(() => state().collectCropProduce(id));
  expect(abacaNextReadyMonth(adult())).toBe(12);
  while (adult().adultMonth < 12) state().advanceWorldTime();
  expect(adult().harvest).toMatchObject({ stage: "ready", readyAt: 12 });
});

it.each([["ready", 8, 0], ["cut", 7, 1], ["tuxied", 7, 2], ["dried", 8, 3]] as const)(
  "expires %s on successful month entry %i without refunds or schedule changes",
  (stage, expiry, payments) => {
    const id = ready();
    for (const task of tasks.slice(0, payments)) expect(state().fundCropProduction(id, task)).toBe(true);
    const { wallet, produceInventory } = state();
    while (adult().adultMonth < expiry - 1) state().advanceWorldTime();
    expect(adult().harvest).toMatchObject({ stage });
    state().advanceWorldTime();
    expect(adult()).toMatchObject({ adultMonth: expiry, harvest: null });
    expect(state().wallet).toBe(wallet);
    expect(state().produceInventory).toBe(produceInventory);
    for (const task of tasks) reject(() => state().fundCropProduction(id, task));
    expect(abacaNextReadyMonth(adult())).toBe(12);
  },
);

it("holds the batch deadline during tuition and December loan decisions", () => {
  const id = ready();
  expect(state().fundCropProduction(id, "cutting")).toBe(true);
  update({ children: [{ id: "student", stage: "adult_child", gender: "male", isStudying: true,
    tuitionDecision: "pending", maturity: { timeTokens: 4, timeTokensMax: 4 }, education: { progress: 0, progressMax: 4 } }] });
  const tuition = state();
  state().advanceWorldTime();
  expect(state()).toBe(tuition);
  update({ children: [], month: 12, quarter: 4, loans: [createLoan(state().lands[0], 1)] });
  const crop = abaca();
  state().advanceWorldTime();
  expect(state().month).toBe(12);
  expect(abaca()).toBe(crop);
  const pending = state();
  state().advanceWorldTime();
  expect(state()).toBe(pending);
  expect(state().carryOverLoan(state().loans[0].id)).toBe(true);
  state().advanceWorldTime();
  expect(state()).toMatchObject({ year: 2, month: 1 });
  expect(adult()).toMatchObject({ adultMonth: 7, progress: 0, harvest: null });
});
