import { prepareAbacaPreparation, prepareAbacaMaintenance, prepareAbacaProduction, tickAbaca } from "./abaca-functions";
import { prepareCacaoPreparation, prepareCacaoMaintenance, prepareCacaoProduction, tickCacao } from "./cacao-functions";
import { prepareBananaPreparation, prepareBananaMaintenance, prepareBananaProduction, tickBanana } from "./banana-functions";
import { prepareCoffeePreparation, prepareCoffeeMaintenance, prepareCoffeeProduction, tickCoffee } from "./coffee-functions";
import type { Yield } from "../yield/yield-types";
import { addYield, makeYield } from "../yield/calculate-yield";
import { prepareRubberPreparation, prepareRubberMaintenance, prepareRubberProduction, tickRubber } from "./rubber-functions";
import { newLongTermPreparation } from "./long-term-crop-functions";
import { prepareFruitPreparation, prepareFruitMaintenance, prepareFruitProduction, tickFruit } from "./fruit-functions";
import { prepareCoconutPreparation, prepareCoconutMaintenance, prepareCoconutProduction, tickCoconut, type RandomSource } from "./coconut-functions";
import type { Land } from "../land/land-types";
import type { Currency } from "../types";
import { CROP_DEFINITIONS, IMPLEMENTED_CROPS } from "./crop-definitions";
import { CASH_CROP_CARDS } from "./cash-crop-data";
import type { AbacaCrop, BananaCrop, CacaoCrop, CropCalendar, CoffeeCrop, CropProductionPayment, Crop, RubberCrop, FruitCrop, CoconutCrop, CashCropKind, CashCrop, CashCropBase, CropKind, CropPlantingRecord } from "./crop-types";

export const hasWholeGold = (wallet: Currency, cost: Currency) =>
  cost.silver === 0 && wallet.gold >= cost.gold;

export const isEligibleRiceLand = (land: Land) =>
  getCropPlacementBlockReason("rice", land) === null;

export const isCashCropDeveloped = (crop: CashCrop) =>
  crop.purchasing.seedsPaid
  && crop.development.plowing
  && crop.development.planting;

export const isCashCropMature = (crop: CashCrop) =>
  crop.maturity.timeTokens >= crop.maturity.timeTokensMax;

// Only completed preparation starts the clock; each successful month advance
// moves planting -> maintenance -> harvest, where progress stays capped.
export const getCashCropStage = (crop: CashCrop) => {
  if (!isCashCropDeveloped(crop)) return "preparation";
  if (isCashCropMature(crop)) return "harvest";
  return crop.maturity.timeTokens === 0 ? "planting" : "maintenance";
};

export function tickCashCropMaturity<T extends CashCrop>(
  crops: T[],
): T[] {
  let changed = false;
  const next = crops.map((crop): T => {
    if (!isCashCropDeveloped(crop) || isCashCropMature(crop)) return crop;

    changed = true;
    return {
      ...crop,
      maturity: {
        ...crop.maturity,
        timeTokens: Math.min(
          crop.maturity.timeTokens + 1,
          crop.maturity.timeTokensMax,
        ),
      },
    };
  });

  return changed ? next : crops;
}

const assertNever = (value: never): never => {
  throw new Error(`Unhandled crop kind: ${String(value)}`);
};

export const isCropKind = (value: unknown): value is CropKind =>
  IMPLEMENTED_CROPS.some((definition) => definition.kind === value);

export const getCropPlacementBlockReason = (kind: CropKind, land: Land) =>
  CROP_DEFINITIONS[kind].getPlacementBlockReason(land);

export const isEligibleCornLand = (land: Land) =>
  getCropPlacementBlockReason("corn", land) === null;

export const canPlantCropOnLand = (kind: CropKind, land: Land) =>
  getCropPlacementBlockReason(kind, land) === null;

export function createCrop(kind: "abaca", landId: Land["id"], year: number, month: number): AbacaCrop;
export function createCrop(kind: "cacao", landId: Land["id"], year: number, month: number): CacaoCrop;
export function createCrop(kind: "banana", landId: Land["id"], year: number, month: number): BananaCrop;
export function createCrop(kind: "coffee", landId: Land["id"], year: number, month: number): CoffeeCrop;
export function createCrop(kind: "rubber", landId: Land["id"], year: number, month: number): RubberCrop;
export function createCrop(kind: "fruit", landId: Land["id"], year: number, month: number): FruitCrop;
export function createCrop(kind: "coconut", landId: Land["id"], year: number, month: number): CoconutCrop;
export function createCrop(kind: CashCropKind, landId: Land["id"], year: number, month: number): CashCrop;
export function createCrop(kind: CropKind, landId: Land["id"], year: number, month: number): Crop;
export function createCrop(kind: CropKind, landId: Land["id"], year: number, month: number): Crop {
  if (kind === "coconut" || kind === "fruit" || kind === "rubber" || kind === "coffee" || kind === "cacao" || kind === "banana" || kind === "abaca") return {
    kind, id: crypto.randomUUID(), landId, startedYear: year, startedMonth: month,
    purchasing: { seedlingPaid: true },
    lifecycle: newLongTermPreparation(),
  };
  const common = {
    id: crypto.randomUUID(), landId, startedYear: year, startedMonth: month,
    purchasing: { seedsPaid: true },
    development: { plowing: false, planting: false },
    maintenancePaid: 0,
    maturity: { timeTokens: 0, timeTokensMax: CASH_CROP_CARDS[kind].growthAdvancesToHarvest },
  } satisfies CashCropBase;
  switch (kind) {
    case "rice": return { ...common, kind, irrigationBonus: null, production: { harvesting: false, hauling: false, drying: false } };
    case "corn": return { ...common, kind, production: { picking: false, shelling: false, hauling: false, drying: false } };
    default: return assertNever(kind);
  }
}

function hasOwnStringKey<T extends object>(object: T, key: unknown): key is Extract<keyof T, string> {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(object, key);
}

export const isDevelopmentTask = (task: unknown) => hasOwnStringKey(CASH_CROP_CARDS.rice.developmentCosts, task);
export const isRiceProductionTask = (task: unknown) => hasOwnStringKey(CASH_CROP_CARDS.rice.productionCosts, task);
export const isCornProductionTask = (task: unknown) => hasOwnStringKey(CASH_CROP_CARDS.corn.productionCosts, task);

type CropPayment = { crop: Crop; cost: Currency };

export function prepareCropDevelopment(
  crop: Crop,
  task: unknown,
  parcelIsIrrigated: boolean | undefined,
): CropPayment | null {
  if (crop.kind === "abaca") return prepareAbacaPreparation(crop, task);
  if (crop.kind === "cacao") return prepareCacaoPreparation(crop, task);
  if (crop.kind === "banana") return prepareBananaPreparation(crop, task);
  if (crop.kind === "coffee") return prepareCoffeePreparation(crop, task);
  if (crop.kind === "rubber") return prepareRubberPreparation(crop, task);
  if (crop.kind === "fruit") return prepareFruitPreparation(crop, task);
  if (crop.kind === "coconut") return prepareCoconutPreparation(crop, task);
  const costs = CASH_CROP_CARDS[crop.kind].developmentCosts;
  if (getCashCropStage(crop) !== "preparation" || !hasOwnStringKey(costs, task) || crop.development[task]) return null;
  const next: CashCrop = {
    ...crop,
    development: { ...crop.development, [task]: true },
  };
  // Preparation completion fixes the bonus for this planting, before growth ticks.
  if (next.kind === "rice" && isCashCropDeveloped(next)) {
    if (parcelIsIrrigated === undefined) return null;
    return { cost: costs[task], crop: { ...next, irrigationBonus: parcelIsIrrigated } };
  }
  return { cost: costs[task], crop: next };
}

export function prepareCropMaintenance(crop: Crop): CropPayment | null {
  if (crop.kind === "abaca") return prepareAbacaMaintenance(crop);
  if (crop.kind === "cacao") return prepareCacaoMaintenance(crop);
  if (crop.kind === "banana") return prepareBananaMaintenance(crop);
  if (crop.kind === "coffee") return prepareCoffeeMaintenance(crop);
  if (crop.kind === "rubber") return prepareRubberMaintenance(crop);
  if (crop.kind === "fruit") return prepareFruitMaintenance(crop);
  if (crop.kind === "coconut") return prepareCoconutMaintenance(crop);
  const card = CASH_CROP_CARDS[crop.kind];
  if (getCashCropStage(crop) !== "maintenance" || crop.maintenancePaid >= card.maintenanceSpaces) return null;
  return { cost: card.maintenanceSpaceCost, crop: { ...crop, maintenancePaid: crop.maintenancePaid + 1 } };
}

export function prepareCropProduction(crop: Crop, task: unknown): CropProductionPayment | null {
  if (crop.kind === "abaca") return prepareAbacaProduction(crop, task);
  if (crop.kind === "cacao") return prepareCacaoProduction(crop, task);
  if (crop.kind === "banana") return prepareBananaProduction(crop, task);
  if (crop.kind === "coffee") return prepareCoffeeProduction(crop, task);
  if (crop.kind === "rubber") return prepareRubberProduction(crop, task);
  if (crop.kind === "fruit") return prepareFruitProduction(crop, task);
  if (crop.kind === "coconut") return prepareCoconutProduction(crop, task);
  if (!isCashCropMature(crop)) return null;
  switch (crop.kind) {
    case "rice": {
      const costs = CASH_CROP_CARDS.rice.productionCosts;
      if (!hasOwnStringKey(costs, task) || crop.production[task]) return null;
      return { cost: costs[task], crop: { ...crop, production: { ...crop.production, [task]: true } } };
    }
    case "corn": {
      const costs = CASH_CROP_CARDS.corn.productionCosts;
      if (!hasOwnStringKey(costs, task) || crop.production[task]) return null;
      return { cost: costs[task], crop: { ...crop, production: { ...crop.production, [task]: true } } };
    }
    default: return assertNever(crop);
  }
}

export const isCropProductionPaid = (crop: CashCrop) => Object.values(crop.production).every(Boolean);
export const getCropYield = (crop: CashCrop): Yield => {
  const card = CASH_CROP_CARDS[crop.kind];
  const baseYield = crop.maintenancePaid === card.maintenanceSpaces ? card.highYield : card.lowYield;
  const bonus = crop.kind === "rice" && crop.irrigationBonus === true ? 1 : 0;
  return addYield(baseYield, makeYield(bonus));
};
export const countRicePlantingsForYear = (history: CropPlantingRecord[], year: number) =>
  history.filter((item) => item.kind === "rice" && item.year === year).length;

export function tickCrops(crops: Crop[], at: CropCalendar, random: RandomSource = Math.random): Crop[] {
  return crops.map((crop) => {
    switch (crop.kind) {
      case "cacao": return tickCacao(crop, random);
      case "banana": return tickBanana(crop, random);
      case "coffee": return tickCoffee(crop, at, random);
      case "rubber": return tickRubber(crop, random);
      case "fruit": return tickFruit(crop, random);
      case "coconut": return tickCoconut(crop, random);
      case "abaca": return tickAbaca(crop, random);
      case "rice":
      case "corn": return tickCashCropMaturity([crop])[0];
      default: return assertNever(crop);
    }
  });
}
