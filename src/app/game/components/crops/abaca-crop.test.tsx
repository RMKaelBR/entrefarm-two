import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { prepareAbacaProduction, tickAbacaAdult } from "@/game-data/crop/abaca-functions";
import { createCrop } from "@/game-data/crop/crop-functions";
import type { AbacaAdult, AbacaCrop } from "@/game-data/crop/crop-types";
import { newLongTermYoung } from "@/game-data/crop/long-term-crop-functions";
import { createLand } from "@/game-data/land/land-functions";
import { ParcelCropPanel } from "./parcel-crop";

const view = vi.hoisted(() => ({
  wallet: { gold: 100, silver: 0 },
  crops: [] as AbacaCrop[],
  startCropPlanting: () => true,
  fundCropDevelopment: () => true,
  fundCropMaintenance: () => true,
  fundCropProduction: () => true,
  fundAllAbacaMaintenance: () => true,
}));
vi.mock("@/state/game-state", () => ({ useGameStore: (selector: (state: typeof view) => unknown) => selector(view) }));
vi.stubGlobal("React", React);
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  view.wallet = { gold: 100, silver: 0 };
  view.crops = [];
});

const foothills = createLand("foothills");
const createAbaca = () => createCrop("abaca", foothills.id, 1, 1);
const render = (crop: AbacaCrop) => {
  view.crops = [crop];
  return renderToStaticMarkup(<ParcelCropPanel land={foothills} />);
};
const enabledButtons = (html: string) => [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)]
  .filter(([, attrs]) => !attrs.includes("disabled"))
  .map(([, , label]) => label);

function ready() {
  let life: AbacaAdult = { phase: "adult", adultMonth: 1, progress: 0, harvest: null };
  while (life.adultMonth < 6) life = tickAbacaAdult(life);
  return life;
}

it("registers abaca in the chooser and shows preparation prices on its occupied parcel", () => {
  expect(renderToStaticMarkup(<ParcelCropPanel land={foothills} />)).toContain('value="abaca">🌿 Abaca');
  const html = render(createAbaca());
  expect(html).toContain("Seedling paid (5 Gold)");
  expect(html).toContain("begin young Month 1");
  expect(enabledButtons(html)).toEqual([
    "Fund Site clearing (1 Gold)", "Fund Seedling hauling (2 Gold)", "Fund Planting (1 Gold)",
  ]);
});

it("shows weighted young funding and checks whole-gold affordability", () => {
  const crop: AbacaCrop = { ...createAbaca(), lifecycle: {
    ...newLongTermYoung(), cropMonth: 5, regularTokens: 1,
    payments: [{ month: 1, weightHundredths: 100 }, { month: 3, weightHundredths: 90 }],
  } };
  view.wallet = { gold: 8, silver: 99 };
  const html = render(crop);
  for (const text of [
    "Crop Month 5 · Period Month 5 / 6", "1 / 8 (1 regular + 0 bonus)", "F&amp;M slots · 2 / 11",
    "Weighted points · 1.9", "Bonus chance · 17.27%", "Current payment weight · 75%", "Remaining F&amp;M cost · 9 Gold",
  ]) expect(html).toContain(text);
  expect(enabledButtons(html)).toEqual(["Fund F&amp;M (1 Gold)"]);
  view.wallet = { gold: 9, silver: 0 };
  expect(enabledButtons(render(crop))).toEqual(["Fund F&amp;M (1 Gold)", "Fund All for F&amp;M"]);
});

it("shows the deadline and unlocks exactly the next action at each adult stage", () => {
  let crop: AbacaCrop = { ...createAbaca(), lifecycle: ready() };
  const onTime = render(crop);
  expect(onTime).toContain("Available to cut · 0.5 ton");
  expect(onTime).toContain("3 reserved slots, funding unavailable");
  expect(onTime).toContain("Fund All for F&amp;M");
  expect(onTime).toContain("Next readiness · Adult Month 12");
  expect(onTime).toContain("Last month to cut · Adult Month 7");
  expect(enabledButtons(onTime)).toEqual(["Cut (1 Gold)"]);
  crop = { ...crop, lifecycle: tickAbacaAdult(ready()) };
  expect(render(crop)).toContain("Available to cut · 0.4 ton");
  view.wallet = { gold: 0, silver: 99 };
  expect(enabledButtons(render(crop))).toEqual([]);
  view.wallet = { gold: 100, silver: 0 };
  for (const [task, deadline, action] of [
    ["cutting", "Last month to tuxy and dry · Adult Month 7", "Tuxy (extract fiber) (4 Gold)"],
    ["tuxying", "Last month to dry · Adult Month 7", "Dry (1 Gold)"],
    ["drying", "Last month to haul · Adult Month 8", "Haul (2 Gold)"],
  ] as const) {
    crop = prepareAbacaProduction(crop, task)!.crop;
    const html = render(crop);
    expect(html).toContain("Locked batch · 0.4 ton");
    expect(html).toContain(deadline);
    expect(enabledButtons(html)).toEqual([action]);
  }
  expect(enabledButtons(render(prepareAbacaProduction(crop, "hauling")!.crop))).toEqual([]);
});
