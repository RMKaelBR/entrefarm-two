"use client";

import {
    abacaAvailableYield, abacaNextReadyMonth, prepareAbacaMaintenance,
    prepareAbacaPreparation, prepareAbacaProduction,
} from "@/game-data/crop/abaca-functions";
import { hasWholeGold } from "@/game-data/crop/crop-functions";
import type { AbacaCrop } from "@/game-data/crop/crop-types";
import { ABACA_CARD as card } from "@/game-data/crop/long-term-crop-data";
import { maintenanceWeightTotal, youngBonusChance, youngPaymentWeight, youngPeriodMonth } from "@/game-data/crop/long-term-crop-functions";
import { formatYield } from "@/game-data/yield/calculate-yield";
import { useGameStore } from "@/state/game-state";
import { Button } from "../button";

const developmentLabels = { siteClearing: "Site clearing", seedlingHauling: "Seedling hauling", planting: "Planting" };
const productionLabels = { cutting: "Cut", tuxying: "Tuxy (extract fiber)", drying: "Dry", hauling: "Haul" };
const deadlineLabels = {
    ready: "Last month to cut",
    cut: "Last month to tuxy and dry",
    tuxied: "Last month to dry",
    dried: "Last month to haul",
};

export function AbacaCropComponent({ crop }: { crop: AbacaCrop }) {
    const wallet = useGameStore(s => s.wallet);
    const develop = useGameStore(s => s.fundCropDevelopment);
    const maintain = useGameStore(s => s.fundCropMaintenance);
    const fundAll = useGameStore(s => s.fundAllAbacaMaintenance);
    const produce = useGameStore(s => s.fundCropProduction);
    const life = crop.lifecycle;
    const maintenance = prepareAbacaMaintenance(crop);
    const fullMaintenance = prepareAbacaMaintenance(crop, "all");
    const harvest = life.phase === "adult" ? life.harvest : null;
    const available = life.phase === "adult" ? abacaAvailableYield(life) : null;

    return <section className="space-y-3 border bg-white p-4">
        <h3 className="font-semibold">🌿 Active Abaca Crop</h3>
        {life.phase === "development" ? <>
            <p>Development · Seedling paid ({card.seedlingCost.gold} Gold)</p>
            <p>Complete all three expenses to begin young Month 1.</p>
            {(["siteClearing", "seedlingHauling", "planting"] as const).map(task => {
                const payment = prepareAbacaPreparation(crop, task);
                return <div key={task}>
                    <p>{developmentLabels[task]} · {life.development[task] ? "Paid" : "Unpaid"}</p>
                    <Button label={`Fund ${developmentLabels[task]} (${card.developmentCosts[task].gold} Gold)`}
                        disabled={!payment || !hasWholeGold(wallet, payment.cost)} onClick={() => develop(crop.id, task)} />
                </div>;
            })}
        </> : <>
            {life.phase === "young" ? <>
                <p>Young · Crop Month {life.cropMonth} · Period Month {youngPeriodMonth(life.cropMonth)} / {card.developmentMaintenancePeriodMonths}</p>
                <p>Development growth · {life.regularTokens + life.bonusTokens} / {card.developmentTokens} ({life.regularTokens} regular + {life.bonusTokens} bonus)</p>
                <p>F&M slots · {life.payments.length} / {card.developmentMaintenanceSlots} · Weighted points · {maintenanceWeightTotal(life.payments) / 100} · Bonus chance · {Number((youngBonusChance(life, card.developmentMaintenanceSlots) * 100).toFixed(2))}%</p>
                <p>Current payment weight · {youngPaymentWeight(life.cropMonth)}% · Remaining F&M cost · {fullMaintenance?.cost.gold ?? 0} Gold</p>
            </> : <>
                <p>Adult Month {life.adultMonth} · Production growth · {life.progress} / {card.productionTokens}</p>
                <p>Next readiness · Adult Month {abacaNextReadyMonth(life)}</p>
                <p>Adult F&M · {card.productionMaintenanceSlots} reserved slots, funding unavailable</p>
            </>}
            <Button label={`Fund F&M (${card.maintenanceCost.gold} Gold)`}
                disabled={!maintenance || !hasWholeGold(wallet, maintenance.cost)} onClick={() => maintain(crop.id)} />
            <Button label="Fund All for F&M" className="ml-2"
                disabled={!fullMaintenance || !hasWholeGold(wallet, fullMaintenance.cost)} onClick={() => fundAll(crop.id)} />
            {life.phase === "adult" && <>
                <h4 className="font-semibold">Harvest and processing</h4>
                {available && <p>Available to cut · {formatYield(available)} ton</p>}
                {harvest && harvest.stage !== "ready" && <p>Locked batch · {formatYield(harvest.quantity)} ton · Stage · {harvest.stage}</p>}
                {harvest ? <p>{deadlineLabels[harvest.stage]} · Adult Month {harvest.expiresAt - 1}</p>
                    : <p>No harvest or batch awaiting collection.</p>}
                <div className="flex flex-wrap gap-2">
                    {(["cutting", "tuxying", "drying", "hauling"] as const).map(task => {
                        const payment = prepareAbacaProduction(crop, task);
                        return <Button key={task} label={`${productionLabels[task]} (${card.productionCosts[task].gold} Gold)`}
                            disabled={!payment || !hasWholeGold(wallet, payment.cost)} onClick={() => produce(crop.id, task)} />;
                    })}
                </div>
            </>}
        </>}
    </section>;
}
