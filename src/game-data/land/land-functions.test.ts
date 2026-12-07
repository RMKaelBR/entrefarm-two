import { describe, expect, it } from "vitest";

import {
    CLEARING_COST_GOLD,
    IRRIGATION_COST_GOLD,
    LAND_PRESETS,
} from "./land-data";
import {
    canClearLand,
    canIrrigateLand,
    clearLand,
    createLand,
    createStartingLandMap,
    getConstructionCostMultiplier,
    getLandElevation,
    getLandMap,
    getSharedEdgeNeighbors,
    irrigateLand,
    withLandCurrentValue,
} from "./land-functions";
import type { LandOrigin } from "./land-types";

const gold = (amount: number, silver = 0) => ({ gold: amount, silver });

describe("createLand", () => {
    it.each([
        ["foothills", "foothills", true, false, 30],
        ["forestedPlains", "plains", false, false, 30],
        ["plains", "plains", true, false, 40],
        ["riverlands", "plains", true, true, 50],
    ] as const)(
        "creates the %s preset",
        (origin, category, isCleared, isIrrigated, currentValue) => {
            expect(createLand(origin)).toEqual({
                id: expect.any(String),
                origin,
                category,
                isCleared,
                isIrrigated,
                currentValue: gold(currentValue),
            });
        },
    );

    it("returns independent parcel values", () => {
        const first = createLand("plains");
        const second = createLand("plains");

        expect(first).not.toBe(second);
        expect(first.id).not.toBe(second.id);
        expect(first.currentValue).not.toBe(second.currentValue);
    });
});

describe("starting land map", () => {
    it("creates one unique parcel per coordinate and displays terrain in row order", () => {
        const { lands, unownedLands } = createStartingLandMap();
        const parcels = [...lands, ...unownedLands];
        const coordinates = [1, 2, 3, 4, 5].flatMap((row) =>
            Array.from("ABCDEF", (column) => `${column}${row}`),
        );
        const rowOrigins = ["foothills", "forestedPlains", "plains", "riverlands", "plains"];

        expect(parcels).toHaveLength(30);
        expect(new Set(parcels.map((land) => land.coordinate))).toEqual(new Set(coordinates));
        expect(new Set(parcels.map((land) => land.id)).size).toBe(30);
        expect(getLandMap(lands, unownedLands).map((tile) => tile.coordinate)).toEqual(coordinates);
        for (const [index, origin] of rowOrigins.entries()) {
            const row = parcels.filter((land) => land.coordinate.endsWith(String(index + 1)));
            expect(row.map((land) => land.origin)).toEqual(Array(6).fill(origin));
        }
        const riverlands = parcels.filter((land) => land.origin === "riverlands");
        expect(riverlands).toHaveLength(6);
        expect(unownedLands.filter((land) => land.origin === "riverlands")).toHaveLength(5);
        for (const land of riverlands) {
            expect(land).toMatchObject({ isCleared: true, isIrrigated: true });
        }
    });

    it.each([
        ["A3", ["A2", "A4", "B3"]],
        ["B3", ["A3", "B2", "B4", "C3"]],
        ["A1", ["A2", "B1"]],
        ["F1", ["E1", "F2"]],
    ] as const)("finds the shared-edge neighbors of %s", (coordinate, expected) => {
        const { lands, unownedLands } = createStartingLandMap();
        const neighbors = getSharedEdgeNeighbors(coordinate, lands, unownedLands);

        expect(neighbors.map((neighbor) => neighbor.coordinate).sort()).toEqual(expected);
    });

    it("reflects the transfer of an unowned neighbor without changing the parcel", () => {
        const { lands, unownedLands } = createStartingLandMap();
        const parcel = unownedLands.find((land) => land.coordinate === "B3")!;
        const neighborsBefore = getSharedEdgeNeighbors("A3", lands, unownedLands);
        expect(neighborsBefore).toContainEqual({ coordinate: "B3", land: parcel, isOwned: false });

        const neighborsAfter = getSharedEdgeNeighbors(
            "A3",
            [...lands, parcel],
            unownedLands.filter((land) => land.id !== parcel.id),
        );
        const transferred = neighborsAfter.find((neighbor) => neighbor.coordinate === "B3");

        expect(transferred?.isOwned).toBe(true);
        expect(transferred?.land).toBe(parcel);
    });
});

describe("land development", () => {
    it("clears then irrigates Forested Plains without losing its identity", () => {
        const forested = createLand("forestedPlains");
        const cleared = clearLand(forested);
        const irrigated = irrigateLand(cleared);

        expect(cleared).toEqual({
            id: forested.id,
            origin: "forestedPlains",
            category: "plains",
            isCleared: true,
            isIrrigated: false,
            currentValue: gold(40),
        });
        expect(irrigated).toEqual({
            id: forested.id,
            origin: "forestedPlains",
            category: "plains",
            isCleared: true,
            isIrrigated: true,
            currentValue: gold(50),
        });
        expect(forested.currentValue).toEqual(gold(30));
        expect(cleared.id).toBe(forested.id);
        expect(irrigated.id).toBe(forested.id);
        expect(cleared).not.toBe(forested);
        expect(irrigated).not.toBe(cleared);
    });

    it("uses Currency arithmetic for adjusted values", () => {
        const forested = createLand("forestedPlains");
        const adjusted = withLandCurrentValue(
            forested,
            gold(31, 5),
        );

        expect(adjusted.id).toBe(forested.id);
        expect(clearLand(adjusted).currentValue).toEqual(gold(41, 5));
    });

    it.each([
        ["foothills", false, false],
        ["forestedPlains", true, false],
        ["plains", false, true],
        ["riverlands", false, false],
    ] as const)(
        "reports eligibility for %s",
        (origin: LandOrigin, canClear, canIrrigate) => {
            const land = createLand(origin);
            expect(canClearLand(land)).toBe(canClear);
            expect(canIrrigateLand(land)).toBe(canIrrigate);
        },
    );

    it("does not change or charge land for invalid and repeated actions", () => {
        const foothills = createLand("foothills");
        const forested = createLand("forestedPlains");
        const riverlands = createLand("riverlands");

        expect(clearLand(foothills)).toBe(foothills);
        expect(irrigateLand(foothills)).toBe(foothills);
        expect(irrigateLand(forested)).toBe(forested);
        expect(irrigateLand(riverlands)).toBe(riverlands);

        const cleared = clearLand(forested);
        expect(clearLand(cleared)).toBe(cleared);
    });
});

describe("land rules", () => {
    it("defines an emoji for every land origin", () => {
        expect(Object.fromEntries(
            Object.entries(LAND_PRESETS).map(([origin, preset]) => [
                origin,
                preset.emoji,
            ]),
        )).toEqual({
            foothills: "⛰",
            forestedPlains: "🌳",
            plains: "☀",
            riverlands: "🌊",
        });
    });

    it.each([
        ["foothills", "upland", 1.5],
        ["plains", "lowland", 1],
    ] as const)("returns rules for %s", (origin, elevation, multiplier) => {
        const land = createLand(origin);
        expect(getLandElevation(land)).toBe(elevation);
        expect(getConstructionCostMultiplier(land)).toBe(multiplier);
    });

    it("defines both development costs as 10 Gold", () => {
        expect(CLEARING_COST_GOLD).toEqual(gold(10));
        expect(IRRIGATION_COST_GOLD).toEqual(gold(10));
    });
});
