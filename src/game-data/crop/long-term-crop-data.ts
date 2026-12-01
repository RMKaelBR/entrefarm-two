import { makeYield } from "../yield/calculate-yield";
import { gold } from "../money/calculate-money";
import type { Currency } from "../types";
import type {
  CacaoDevelopmentTask, CacaoProductionTask, CoffeeDevelopmentTask, CoffeeProductionTask, CoconutDevelopmentTask, CoconutProductionTask, 
  RubberDevelopmentTask, RubberProductionTask, FruitDevelopmentTask, FruitProductionTask, BananaDevelopmentTask, BananaProductionTask,
  AbacaDevelopmentTask, AbacaProductionTask, LongTermCropDefinition,
} from "./crop-types";

export const LONG_TERM_RULES = {
  monthsPerGrowthToken: 3,
  developmentMaintenancePeriodMonths: 6,
  maintenanceCost: gold(1),
} as const;

export const YOUNG_PAYMENT_WEIGHTS = [100, 100, 90, 90, 75, 75] as const;

type CardInput = Omit<LongTermCropDefinition, keyof typeof LONG_TERM_RULES | "productionCycleMonths">;

export function defineLongTermCrop<const T extends CardInput>(input: T) {
  return {
    ...input,
    ...LONG_TERM_RULES,
    productionCycleMonths: input.productionTokens * LONG_TERM_RULES.monthsPerGrowthToken,
  };
}

export const COCONUT_CARD = defineLongTermCrop({
  seedlingCost: gold(1),
  developmentCosts: { siteClearing: gold(1), seedlingHauling: gold(1), planting: gold(1) } satisfies Record<CoconutDevelopmentTask, Currency>,
  developmentTokens: 32,
  developmentMaintenanceSlots: 8,
  productionTokens: 1,
  productionMaintenanceSlots: 1,
  monthTwoChance: 0.75,
  productionCosts: { climbingPiling: gold(1), husking: gold(1), hauling: gold(2) } satisfies Record<CoconutProductionTask, Currency>,
  readyYield: { high: makeYield(3), low: makeYield(2) },
  fallenYield: { high: makeYield(2), low: makeYield(1) },
});

export const FRUIT_CARD = defineLongTermCrop({
  seedlingCost: gold(2),
  developmentCosts: {
    siteClearing: gold(1), seedlingHauling: gold(1), planting: gold(1),
  } satisfies Record<FruitDevelopmentTask, Currency>,
  developmentTokens: 20,
  developmentMaintenanceSlots: 15,
  productionTokens: 4,
  productionMaintenanceSlots: 3,
  productionCosts: {
    harvesting: gold(7), hauling: gold(3),
  } satisfies Record<FruitProductionTask, Currency>,
  readyYield: { high: makeYield(12), low: makeYield(8) },
  overripeYield: { high: makeYield(3), low: makeYield(2) },
});

export const RUBBER_CARD = defineLongTermCrop({
  seedlingCost: gold(2),
  developmentCosts: {
    siteClearing: gold(1), seedlingHauling: gold(1), planting: gold(1),
  } satisfies Record<RubberDevelopmentTask, Currency>,
  developmentTokens: 16,
  developmentMaintenanceSlots: 15,
  productionTokens: 1,
  productionMaintenanceSlots: 1,
  productionCosts: {
    tapping: gold(1), hauling: gold(1),
  } satisfies Record<RubberProductionTask, Currency>,
  readyYield: { high: makeYield(3), low: makeYield(2) },
  lateYield: makeYield(1),
});

export const COFFEE_CARD = defineLongTermCrop({
  seedlingCost: gold(5),
  developmentCosts: {
    siteClearing: gold(1), seedlingHauling: gold(1), planting: gold(2),
  } satisfies Record<CoffeeDevelopmentTask, Currency>,
  developmentTokens: 8,
  developmentMaintenanceSlots: 14,
  productionTokens: 4,
  productionMaintenanceSlots: 8,
  productionCosts: {
    harvesting: gold(4), dryingMilling: gold(4), hauling: gold(2),
  } satisfies Record<CoffeeProductionTask, Currency>,
  harvestYield: {
    11: { high: makeYield(0, 5), low: makeYield(0, 2) },
    12: { high: makeYield(0, 5), low: makeYield(0, 2) },
    1: { high: makeYield(0, 3), low: makeYield(0, 1) },
    2: { high: makeYield(0, 2), low: makeYield(0, 1) },
  },
});

export const CACAO_CARD = defineLongTermCrop({
  seedlingCost: gold(4),
  developmentCosts: {
    siteClearing: gold(1), seedlingHauling: gold(1), planting: gold(1),
  } satisfies Record<CacaoDevelopmentTask, Currency>,
  developmentTokens: 11,
  developmentMaintenanceSlots: 4,
  productionTokens: 2,
  productionMaintenanceSlots: 5,
  productionCosts: {
    harvesting: gold(1), splittingFermentingDrying: gold(1), hauling: gold(1),
  } satisfies Record<CacaoProductionTask, Currency>,
  readyYield: { high: makeYield(0, 2), low: makeYield(0, 1) },
  lateYield: makeYield(0, 1),
});

export const BANANA_CARD = defineLongTermCrop({
  seedlingCost: gold(6),
  developmentCosts: { siteClearing: gold(1), seedlingHauling: gold(2), planting: gold(1) } satisfies Record<BananaDevelopmentTask, Currency>,
  developmentTokens: 4,
  developmentMaintenanceSlots: 11,
  productionTokens: 1,
  productionMaintenanceSlots: 2,
  productionCosts: { harvesting: gold(2), hauling: gold(2) } satisfies Record<BananaProductionTask, Currency>,
  readyYield: { high: makeYield(7, 0), low: makeYield(4, 0) },
});

export const ABACA_CARD = defineLongTermCrop({
  seedlingCost: gold(5),
  developmentCosts: { siteClearing: gold(1), seedlingHauling: gold(2), planting: gold(1) } satisfies Record<AbacaDevelopmentTask, Currency>,
  developmentTokens: 8,
  developmentMaintenanceSlots: 11,
  productionTokens: 2,
  productionMaintenanceSlots: 3,
  productionCosts: {
    cutting: gold(1), tuxying: gold(4), drying: gold(1), hauling: gold(2),
  } satisfies Record<AbacaProductionTask, Currency>,
  readyYield: { high: makeYield(0, 5), low: makeYield(0, 5) },
  lateYield: makeYield(0, 4),
});
