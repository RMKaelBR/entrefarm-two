"use client";

import { useState } from "react";
import { IMPLEMENTED_CROPS } from "@/game-data/crop/crop-definitions";
import { totalProduce } from "@/game-data/crop/produce-functions";
import { formatYield, yieldToTenths } from "@/game-data/yield/calculate-yield";
import { useGameStore } from "@/state/game-state";
import { Button } from "../button";
import { SaleDialog } from "./sale-dialog";

export function ProduceInventory() {
    const inventory = useGameStore((state) => state.produceInventory);
    const [open, setOpen] = useState(false);
    const totals = IMPLEMENTED_CROPS.map(({ kind, name, emoji }) => ({
        kind, name, emoji, quantity: totalProduce(inventory[kind]),
    }));
    const hasStock = totals.some(({ quantity }) => yieldToTenths(quantity) > 0);

    return (
        <section className="space-y-2 border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Held produce</h2>
                <Button label="Sell produce" disabled={!hasStock} onClick={() => setOpen(true)} />
            </div>
            <dl>
                {totals.map(({ kind, name, emoji, quantity }) => (
                    <div key={kind}>
                        <dt><span aria-hidden="true">{emoji}</span> {name}</dt>
                        <dd>{formatYield(quantity)} produce units</dd>
                    </div>
                ))}
            </dl>
            {open && <SaleDialog onDismiss={() => setOpen(false)} />}
        </section>
    );
}
