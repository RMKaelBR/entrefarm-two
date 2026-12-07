export const LAND_ORIGINS = [
    "foothills",
    "forestedPlains",
    "plains",
    "riverlands",
] as const;

import type { Currency } from "../types";

export const LAND_COLUMNS = ["A", "B", "C", "D", "E", "F"] as const;
export const LAND_ROWS = [1, 2, 3, 4, 5] as const;
export type LandRow = (typeof LAND_ROWS)[number];
export type LandCoordinate = `${(typeof LAND_COLUMNS)[number]}${LandRow}`;

export type LandOrigin = (typeof LAND_ORIGINS)[number];
export type LandCategory = "foothills" | "plains";
export type Elevation = "upland" | "lowland";

type LandIdentity = {
    id: string;
    readonly coordinate?: LandCoordinate;
    origin: LandOrigin;
    currentValue: Currency;
}

export type FoothillsLand = LandIdentity & {
    origin: "foothills";
    category: "foothills";
    isCleared: true;
    isIrrigated: false;
}

export type PlainsDevelopmentState =
    | { isCleared: false; isIrrigated: false }
    | { isCleared: true; isIrrigated: false }
    | { isCleared: true; isIrrigated: true };

export type PlainsLand = LandIdentity & {
    origin: Exclude<LandOrigin, "foothills">;
    category: "plains";
} & PlainsDevelopmentState;

export type Land = FoothillsLand | PlainsLand;
export type BoardLand = Land & { readonly coordinate: LandCoordinate };
