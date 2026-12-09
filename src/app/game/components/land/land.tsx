"use client";

import {
    CLEARING_COST_GOLD,
    IRRIGATION_COST_GOLD,
    LAND_PRESETS,
} from "@/game-data/land/land-data";
import {
    canClearLand,
    checkIrrigationPurchase,
    getConstructionCostMultiplier,
    getLandElevation,
    getLandMap,
    type IrrigationPurchaseBlocker,
} from "@/game-data/land/land-functions";
import {
    calculateLoanPrincipal,
    findLoanForLand,
} from "@/game-data/loan/loan-functions";
import { canAffordCurrency } from "@/game-data/money/calculate-money";
import { useGameStore } from "@/state/game-state";
import { ParcelCropPanel } from "../crops/parcel-crop";
import { Button } from "../button";

const irrigationBlockerMessage: Record<IrrigationPurchaseBlocker, string> = {
    "not-owned": "You must own this parcel to irrigate it.",
    "upland": "Irrigation is available on lowland parcels.",
    "uncleared": "Clear this parcel before irrigating it.",
    "already-irrigated": "This parcel is already irrigated.",
    "no-water-access": "This parcel must share an edge with a river tile or irrigated lowland.",
    "insufficient-funds": "Not enough gold to irrigate this parcel.",
};

export const LandComponent = () => {
    const lands = useGameStore((state) => state.lands);
    const unownedLands = useGameStore((state) => state.unownedLands);
    const loans = useGameStore((state) => state.loans);
    const wallet = useGameStore((state) => state.wallet);
    const clearOwnedLand = useGameStore((state) => state.clearOwnedLand);
    const irrigateOwnedLand = useGameStore((state) => state.irrigateOwnedLand);
    const takeLandLoan = useGameStore((state) => state.takeLandLoan);
    const repayLoan = useGameStore((state) => state.repayLoan);
    const carryOverLoan = useGameStore((state) => state.carryOverLoan);
    const tiles = getLandMap(lands, unownedLands);

    return (
        <section className="space-y-3">
            <section className="space-y-2" aria-labelledby="land-map-heading">
                <h2 id="land-map-heading" className="font-semibold">Land Map</h2>
                <div className="overflow-x-auto">
                    <ul role="list" className="grid min-w-[22rem] max-w-lg grid-cols-6 gap-1">
                        {tiles.map(({ coordinate, land, isOwned }) => (
                            <li
                                key={coordinate}
                                className={[
                                    "flex aspect-square flex-col items-center justify-center",
                                    "rounded border text-center text-[10px] leading-tight",
                                    land.origin === "riverlands" ? "bg-sky-100" : "bg-white",
                                    isOwned ? "border-emerald-700" : "border-slate-300",
                                ].join(" ")}
                            >
                                <span className="font-semibold">{coordinate}</span>
                                <span>{LAND_PRESETS[land.origin].label}</span>
                                {isOwned && <span className="font-semibold text-emerald-800">Owned</span>}
                            </li>
                        ))}
                    </ul>
                </div>
            </section>
            <h2 className="font-semibold">Owned Land</h2>
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {lands.map((land) => {
                    const clearable = canClearLand(land);
                    const irrigation = checkIrrigationPurchase(land.id, lands, unownedLands, wallet);
                    const clearAffordable = canAffordCurrency(wallet, CLEARING_COST_GOLD);
                    const loan = findLoanForLand(loans, land.id);
                    const proceeds = calculateLoanPrincipal(land.currentValue);
                    const canRepay = loan
                        ? canAffordCurrency(wallet, loan.outstandingBalance)
                        : false;

                    return (
                        <article key={land.id} className="min-w-0 space-y-3 rounded border bg-white p-4">
                            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                                <dt>Land ID</dt>
                                <dd className="min-w-0 break-all">{land.id}</dd>
                                {land.coordinate && (
                                    <>
                                        <dt>Coordinate</dt>
                                        <dd>{land.coordinate}</dd>
                                    </>
                                )}
                                <dt>Parcel</dt>
                                <dd>
                                    <span aria-hidden="true">
                                        {LAND_PRESETS[land.origin].emoji}
                                    </span>{" "}
                                    {LAND_PRESETS[land.origin].label}
                                </dd>
                                <dt>Elevation</dt>
                                <dd>{getLandElevation(land)}</dd>
                                <dt>Current value</dt>
                                <dd>{land.currentValue.gold} gold {land.currentValue.silver} silver</dd>
                                <dt>Cleared</dt>
                                <dd>{land.isCleared ? "Yes" : "No"}</dd>
                                <dt>Irrigated</dt>
                                <dd>{land.isIrrigated ? "Yes" : "No"}</dd>
                                <dt>Construction cost</dt>
                                <dd>{getConstructionCostMultiplier(land)}x</dd>
                            </dl>

                            {!loan && (
                                <Button
                                    label={`Borrow ${proceeds.gold} Gold ${proceeds.silver} Silver`}
                                    onClick={() => takeLandLoan(land.id)}
                                />
                            )}
                            {loan?.status === "active" && (
                                <p className="text-sm text-amber-700">
                                    Pledged as collateral — outstanding: {loan.outstandingBalance.gold} gold {loan.outstandingBalance.silver} silver.
                                </p>
                            )}
                            {loan?.status === "pending" && (
                                <div className="space-y-2">
                                    <p className="text-sm text-red-700">
                                        Amount due: {loan.outstandingBalance.gold} gold {loan.outstandingBalance.silver} silver.
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            disabled={!canRepay}
                                            label={canRepay ? "Repay Loan" : "Cannot Afford Repayment"}
                                            onClick={() => repayLoan(loan.id)}
                                        />
                                        <Button
                                            label="Carry Over"
                                            onClick={() => carryOverLoan(loan.id)}
                                        />
                                    </div>
                                </div>
                            )}

                            {clearable && (
                                <div className="space-y-1">
                                    <Button
                                        disabled={!clearAffordable}
                                        label={clearAffordable
                                            ? `Clear for ${CLEARING_COST_GOLD.gold} Gold`
                                            : `Need ${CLEARING_COST_GOLD.gold} Gold to Clear`}
                                        onClick={() => clearOwnedLand(land.id)}
                                    />
                                    {!clearAffordable && (
                                        <p className="text-sm text-red-700">
                                            Not enough gold to clear this parcel.
                                        </p>
                                    )}
                                </div>
                            )}
                            {land.isIrrigated ? (
                                <p className="text-sm text-emerald-700">
                                    {irrigationBlockerMessage["already-irrigated"]}
                                </p>
                            ) : (
                                <div className="space-y-1">
                                    <Button
                                        disabled={!irrigation.allowed}
                                        label={`Irrigate for ${IRRIGATION_COST_GOLD.gold} Gold`}
                                        onClick={() => irrigateOwnedLand(land.id)}
                                    />
                                    {!irrigation.allowed && (
                                        <p className="text-sm text-slate-700">
                                            {irrigationBlockerMessage[irrigation.reason]}
                                        </p>
                                    )}
                                </div>
                            )}
                            <ParcelCropPanel land={land} />
                        </article>
                    );
                })}
            </div>
        </section>
    );
};
