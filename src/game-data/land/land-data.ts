import type { Currency } from "../types";
import { LAND_COLUMNS, LAND_ROWS } from "./land-types";
import type { Elevation, Land, LandCategory, LandOrigin, LandRow } from "./land-types";

const LAND_ROW_ORIGINS = {
    1: "foothills",
    2: "forestedPlains",
    3: "plains",
    4: "riverlands",
    5: "plains",
} as const satisfies Record<LandRow, LandOrigin>;

export const LAND_MAP_LAYOUT = LAND_ROWS.flatMap((row) =>
    LAND_COLUMNS.map((column) => ({
        coordinate: `${column}${row}` as const,
        origin: LAND_ROW_ORIGINS[row],
    })),
);

export type LandCategoryDefinition = {
    label: string;
    elevation: Elevation;
    constructionCostMultiplier: number;
}

export const LAND_CATEGORY_DEFINITIONS = {
    foothills: {
        label: "Foothills",
        elevation: "upland",
        constructionCostMultiplier: 1.5,
    },
    plains: {
        label: "Plains",
        elevation: "lowland",
        constructionCostMultiplier: 1,
    },
} as const satisfies Record<LandCategory, LandCategoryDefinition>;

export const CLEARING_COST_GOLD = {
    gold: 10,
    silver: 0,
} as const satisfies Currency;

export const IRRIGATION_COST_GOLD = {
    gold: 10,
    silver: 0,
} as const satisfies Currency;

type LandInitialState = Land extends infer LandVariant
    ? LandVariant extends Land
        ? Omit<LandVariant, "id" | "origin" | "coordinate">
        : never
    : never;

type LandPresetTable = Record<LandOrigin, {
    emoji: string;
    label: string;
    initialState: LandInitialState;
}>;

export const LAND_PRESETS = {
    foothills: {
        emoji: "⛰",
        label: "Foothills",
        initialState: {
            category: "foothills",
            isCleared: true,
            isIrrigated: false,
            currentValue: { gold: 30, silver: 0 }
        }
    },
    forestedPlains: {
        emoji: "🌳",
        label: "Forested Plains",
        initialState: {
            category: "plains",
            isCleared: false,
            isIrrigated: false,
            currentValue: { gold: 30, silver: 0 }
        }
    },
    plains: {
        emoji: "☀",
        label: "Plains",
        initialState: {
            category: "plains",
            isCleared: true,
            isIrrigated: false,
            currentValue: { gold: 40, silver: 0 }
        }
    },
    riverlands: {
        emoji: "🌊",
        label: "Riverlands",
        initialState: {
            category: "plains",
            isCleared: true,
            isIrrigated: true,
            currentValue: { gold: 50, silver: 0 }
        }
    }
} as const satisfies LandPresetTable;
