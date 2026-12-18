"use client";

import { useEffect, useRef, useState } from "react";
import { IMPLEMENTED_CROPS } from "@/game-data/crop/crop-definitions";
import { totalProduce } from "@/game-data/crop/produce-functions";
import { quoteSale, type Selection } from "@/game-data/market/farmgate";
import { marketPrice } from "@/game-data/market/prices";
import { formatYield, tenthsToYield, yieldToTenths } from "@/game-data/yield/calculate-yield";
import { useGameStore } from "@/state/game-state";
import { Button } from "../button";

const tons = (count: number) => formatYield(tenthsToYield(count));

export function SaleDialog({ onDismiss }: { onDismiss: () => void }) {
    const stock = useGameStore(state => state.produceInventory);
    const year = useGameStore(state => state.year);
    const quarter = useGameStore(state => state.quarter);
    const sellHeldProduce = useGameStore(state => state.sellHeldProduce);
    const rows = IMPLEMENTED_CROPS.map(({ kind, name }) => ({
        kind, name, held: yieldToTenths(totalProduce(stock[kind])),
    })).filter(row => row.held > 0);
    const selectAll = (): Selection => Object.fromEntries(rows.map(row => [row.kind, row.held]));

    const [draft, setDraft] = useState<Selection>(selectAll);
    const [error, setError] = useState("");
    const quote = quoteSale(stock, year, quarter, draft);
    const invalid = !quote && Object.values(draft).some(count => count > 0);
    const dialog = useRef<HTMLDialogElement>(null);
    const submitting = useRef(false);

    useEffect(() => {
        dialog.current?.showModal();
    }, []);

    function updateDraft(next: Selection) {
        setError("");
        setDraft(next);
    }

    function confirmSale() {
        if (!quote || submitting.current) return;
        submitting.current = true;
        if (sellHeldProduce(draft, quote.rates)) {
            dialog.current?.close();
            return;
        }
        submitting.current = false;
        setError("Sale failed. Review the available quantities and prices before trying again.");
    }

    return (
        <dialog ref={dialog} aria-labelledby="sale-title" onClose={onDismiss}
            className="m-auto w-full max-w-lg rounded-xl p-5 backdrop:bg-black/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="sale-title" className="text-lg font-semibold">Sell produce</h2>
                <Button label="Reset to all" variant="secondary" onClick={() => updateDraft(selectAll())} />
            </div>
            <p className="my-2 text-sm">Farmgate prices · Year {year}, Q{quarter} · Free pickup</p>
            {rows.map(({ kind, name, held }) => {
                const count = draft[kind] ?? 0;
                const line = quote?.lines.find(item => item.kind === kind);
                const rate = line?.rate ?? marketPrice(kind, year, quarter);
                const proceeds = count === 0 ? 0 : line ? line.exact / 10 : null;
                return (
                    <label key={kind} className="block space-y-1 border-t py-3">
                        <span className="flex justify-between gap-2">
                            <strong>{name}</strong>
                            <span>{tons(count)} of {tons(held)} tons</span>
                        </span>
                        <input type="range" aria-label={name} aria-valuetext={tons(count) + " tons"}
                            className="block w-full accent-emerald-600"
                            min={0} max={held} step={1} value={count}
                            onChange={event => updateDraft({ ...draft, [kind]: event.currentTarget.valueAsNumber })} />
                        <span className="flex justify-between gap-2 text-sm">
                            <span>{rate === null ? "Price unavailable" : rate + " silver/ton"}</span>
                            <span>{proceeds === null ? "Unavailable" : proceeds + " silver"}</span>
                        </span>
                    </label>
                );
            })}
            <div className="border-t py-3">
                <p aria-live="polite" className="font-semibold">
                    Total payout: {invalid ? "Unavailable" :
                        `${quote?.payout.gold ?? 0} gold ${quote?.payout.silver ?? 0} silver`}
                </p>
                <p className="text-sm">The total rounds down to whole silver.</p>
                {(error || invalid) && (
                    <p role="alert" className="text-sm text-red-700">
                        {error || "Check prices and quantities or reset to all available produce."}
                    </p>
                )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
                <Button label="Cancel" variant="secondary" onClick={() => dialog.current?.close()} />
                <Button label="Sell selected produce" disabled={!quote} onClick={confirmSale} />
            </div>
        </dialog>
    );
}
