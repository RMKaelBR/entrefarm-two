import { CLEARING_COST_GOLD, IRRIGATION_COST_GOLD, LAND_CATEGORY_DEFINITIONS, LAND_MAP_LAYOUT, LAND_PRESETS } from "./land-data";
import { addCurrency, canAffordCurrency } from "../money/calculate-money";
import type { Currency } from "../types";
import type { BoardLand, Elevation, Land, LandCoordinate, LandOrigin, PlainsLand } from "./land-types";

const STARTING_LAND_COORDINATES = new Set<LandCoordinate>(["A1", "A2", "A3"]);

export function createLand(origin: LandOrigin): Land {
    const id = crypto.randomUUID();
    switch (origin) {
        case "foothills":
            return {
                id,
                origin,
                ...LAND_PRESETS.foothills.initialState,
                currentValue: { ...LAND_PRESETS.foothills.initialState.currentValue },
            };
        case "forestedPlains":
            return {
                id,
                origin,
                ...LAND_PRESETS.forestedPlains.initialState,
                currentValue: { ...LAND_PRESETS.forestedPlains.initialState.currentValue },
            };
        case "plains":
            return {
                id,
                origin,
                ...LAND_PRESETS.plains.initialState,
                currentValue: { ...LAND_PRESETS.plains.initialState.currentValue },
            };
        case "riverlands":
            return {
                id,
                origin,
                ...LAND_PRESETS.riverlands.initialState,
                currentValue: { ...LAND_PRESETS.riverlands.initialState.currentValue },
            };
    }
}

export function createStartingLandMap() {
    const lands: BoardLand[] = [];
    const unownedLands: BoardLand[] = [];

    for (const { coordinate, origin } of LAND_MAP_LAYOUT) {
        const land: BoardLand = { ...createLand(origin), coordinate };
        const collection = STARTING_LAND_COORDINATES.has(coordinate) ? lands : unownedLands;
        collection.push(land);
    }

    return { lands, unownedLands };
}

export function getLandMap(lands: readonly Land[], unownedLands: readonly BoardLand[]) {
    const byCoordinate = new Map<LandCoordinate, { land: Land; isOwned: boolean }>();

    for (const land of unownedLands) {
        byCoordinate.set(land.coordinate, { land, isOwned: false });
    }
    for (const land of lands) {
        if (land.coordinate !== undefined) {
            byCoordinate.set(land.coordinate, { land, isOwned: true });
        }
    }

    return LAND_MAP_LAYOUT.flatMap(({ coordinate }) => {
        const tile = byCoordinate.get(coordinate);
        return tile ? [{ coordinate, ...tile }] : [];
    });
}

export function getSharedEdgeNeighbors(
    coordinate: LandCoordinate,
    lands: readonly Land[],
    unownedLands: readonly BoardLand[],
) {
    return getLandMap(lands, unownedLands).filter(({ coordinate: neighbor }) => {
        const columnDistance = Math.abs(neighbor.charCodeAt(0) - coordinate.charCodeAt(0));
        const rowDistance = Math.abs(Number(neighbor[1]) - Number(coordinate[1]));
        return columnDistance + rowDistance === 1;
    });
}

type UnclearedPlainsLand = Extract<
    PlainsLand,
    { isCleared: false; isIrrigated: false }
>;

type IrrigablePlainsLand = Extract<
    PlainsLand,
    { isCleared: true; isIrrigated: false }
>;

export function canClearLand(land: Land): land is UnclearedPlainsLand {
    return land.category === "plains" && land.isCleared === false;
}

export function canIrrigateLand(land: Land): land is IrrigablePlainsLand {
    return land.category === "plains"
        && land.isCleared === true
        && land.isIrrigated === false;
}

export type IrrigationPurchaseBlocker =
    | "not-owned"
    | "upland"
    | "uncleared"
    | "already-irrigated"
    | "no-water-access"
    | "insufficient-funds";

type IrrigationPurchaseCheck =
    | { allowed: true; land: IrrigablePlainsLand }
    | { allowed: false; reason: IrrigationPurchaseBlocker };

export function checkIrrigationPurchase(
    landId: Land["id"],
    lands: readonly Land[],
    unownedLands: readonly BoardLand[],
    wallet: Currency,
): IrrigationPurchaseCheck {
    const land = lands.find((parcel) => parcel.id === landId);
    if (!land) return { allowed: false, reason: "not-owned" };

    if (!canIrrigateLand(land)) {
        if (land.category === "foothills") return { allowed: false, reason: "upland" };
        if (land.isIrrigated) return { allowed: false, reason: "already-irrigated" };
        return { allowed: false, reason: "uncleared" };
    }

    const hasWaterAccess = land.coordinate !== undefined
        && getSharedEdgeNeighbors(land.coordinate, lands, unownedLands).some(
            ({ land: neighbor }) => neighbor.origin === "riverlands"
                || (neighbor.category === "plains" && neighbor.isIrrigated),
        );
    if (!hasWaterAccess) return { allowed: false, reason: "no-water-access" };
    if (!canAffordCurrency(wallet, IRRIGATION_COST_GOLD)) {
        return { allowed: false, reason: "insufficient-funds" };
    }

    return { allowed: true, land };
}

export function clearLand(land: Land): Land {
    if (!canClearLand(land)) return land;

    return {
        ...land,
        isCleared: true,
        currentValue: addCurrency(land.currentValue, CLEARING_COST_GOLD),
    };
}

export function irrigateLand(land: Land): Land {
    if (!canIrrigateLand(land)) return land;
    
    return {
        ...land,
        isIrrigated: true,
        currentValue: addCurrency(land.currentValue, IRRIGATION_COST_GOLD),
    };
}

export const getLandElevation = (land: Land): Elevation =>
    LAND_CATEGORY_DEFINITIONS[land.category].elevation;

export const getConstructionCostMultiplier = (land: Land): number =>
    LAND_CATEGORY_DEFINITIONS[land.category].constructionCostMultiplier;

export function withLandCurrentValue(
    land: Land,
    currentValue: Currency,
): Land {
    return { ...land, currentValue: { ...currentValue } };
}
