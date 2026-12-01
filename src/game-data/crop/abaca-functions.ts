import { ABACA_CARD as card } from "./long-term-crop-data";
import type { AbacaAdult, AbacaCrop, AbacaHarvest, AbacaYoung, CropProductionPayment } from "./crop-types";
import {
  advanceYoungTrack, prepareLongTermPreparation, prepareYoungMaintenance,
  productionProgressAfterAdvance, type RandomSource,
} from "./long-term-crop-functions";
import type { Currency } from "../types";
import type { Yield } from "../yield/yield-types";

type AbacaPayment = { crop: AbacaCrop; cost: Currency };

export function prepareAbacaPreparation(crop: AbacaCrop, task: unknown): AbacaPayment | null {
  if (crop.lifecycle.phase !== "development") return null;
  const payment = prepareLongTermPreparation(crop.lifecycle, card.developmentCosts, task);
  return payment ? { cost: payment.cost, crop: { ...crop, lifecycle: payment.state } } : null;
}

export function prepareAbacaMaintenance(
  crop: AbacaCrop, mode: "one" | "all" = "one",
): AbacaPayment | null {
  if (crop.lifecycle.phase !== "young") return null;
  const payment = prepareYoungMaintenance(crop.lifecycle, card.developmentMaintenanceSlots, mode);
  return payment ? { cost: payment.cost, crop: { ...crop, lifecycle: payment.state } } : null;
}

export function matureAbacaIfReady(young: AbacaYoung): AbacaYoung | AbacaAdult {
  const total = young.regularTokens + young.bonusTokens;
  if (total < card.developmentTokens) return young;
  return { phase: "adult", adultMonth: 1, progress: total - card.developmentTokens, harvest: null };
}

export function tickAbaca(crop: AbacaCrop, random: RandomSource): AbacaCrop {
  const life = crop.lifecycle;
  if (life.phase === "development") return crop;
  const lifecycle = life.phase === "young"
    ? matureAbacaIfReady(advanceYoungTrack(life, card.developmentMaintenanceSlots, random))
    : tickAbacaAdult(life);
  return { ...crop, lifecycle };
}

export function tickAbacaAdult(adult: AbacaAdult): AbacaAdult {
  const adultMonth = adult.adultMonth + 1;
  const progress = productionProgressAfterAdvance(
    adult.progress, adultMonth, card.productionTokens, card.monthsPerGrowthToken,
  );
  if (progress >= card.productionTokens) {
    return {
      ...adult, adultMonth, progress: 0,
      harvest: { stage: "ready", readyAt: adultMonth, expiresAt: adultMonth + 2 },
    };
  }
  const harvest = adult.harvest && adultMonth < adult.harvest.expiresAt ? adult.harvest : null;
  return { ...adult, adultMonth, progress, harvest };
}

export function abacaNextReadyMonth(adult: AbacaAdult): number {
  const cadence = card.monthsPerGrowthToken;
  const latestBoundary = adult.adultMonth - adult.adultMonth % cadence;
  return latestBoundary + (card.productionTokens - adult.progress) * cadence;
}

export function abacaAvailableYield(adult: AbacaAdult): Yield | null {
  const { harvest, adultMonth } = adult;
  if (harvest?.stage !== "ready" || adultMonth < harvest.readyAt
    || adultMonth >= harvest.expiresAt) return null;
  return adultMonth === harvest.readyAt ? card.readyYield.high : card.lateYield;
}

export function prepareAbacaProduction(
  crop: AbacaCrop, task: unknown,
): CropProductionPayment<AbacaCrop> | null {
  const adult = crop.lifecycle;
  if (adult.phase !== "adult") return null;
  const { harvest, adultMonth } = adult;
  if (!harvest || adultMonth >= harvest.expiresAt) return null;
  const withHarvest = (next: AbacaHarvest | null): AbacaCrop => ({
    ...crop, lifecycle: { ...adult, harvest: next },
  });

  switch (task) {
    case "cutting": {
      const quantity = abacaAvailableYield(adult);
      if (!quantity) return null;
      return {
        cost: card.productionCosts.cutting,
        crop: withHarvest({ stage: "cut", quantity: { ...quantity }, expiresAt: adultMonth + 1 }),
      };
    }
    case "tuxying":
      if (harvest.stage !== "cut") return null;
      return {
        cost: card.productionCosts.tuxying,
        crop: withHarvest({ ...harvest, stage: "tuxied" }),
      };
    case "drying":
      if (harvest.stage !== "tuxied") return null;
      return {
        cost: card.productionCosts.drying,
        crop: withHarvest({ ...harvest, stage: "dried", expiresAt: adultMonth + 2 }),
      };
    case "hauling":
      if (harvest.stage !== "dried") return null;
      return {
        cost: card.productionCosts.hauling,
        crop: withHarvest(null),
        collectedProduce: { kind: "abaca", quantity: harvest.quantity },
      };
    default:
      return null;
  }
}
