import { addProduceToInventory, createProduceInventory, removeProduceFromInventory } from "@/game-data/crop/produce-functions";
import { prepareCacaoFullMaintenance } from "@/game-data/crop/cacao-functions";
import { prepareBananaFullMaintenance } from "@/game-data/crop/banana-functions";
import { prepareAbacaMaintenance } from "@/game-data/crop/abaca-functions";
import { prepareCoffeeFullMaintenance } from "@/game-data/crop/coffee-functions";
import { prepareRubberFullMaintenance } from "@/game-data/crop/rubber-functions";
import { canCollectFruit, fruitYield, collectFruitCycle, prepareFruitFullMaintenance } from "@/game-data/crop/fruit-functions";
import { canCollectCoconut, coconutYield, finishAdultCycle, prepareCoconutFullMaintenance } from "@/game-data/crop/coconut-functions";
import { create } from 'zustand';
import {
    childNeedsQuarterlyTuitionDecision,
    markChildTuitionPaid,
    optOutChildEducation as transitionChildEducationOptOut,
    pauseChildEducation,
    setChildLaborJob,
} from '@/game-data/family/education-functions';
import {
    createChild,
    prepareChildForHousehold,
    updateChildById,
} from '@/game-data/family/family-functions';
import { CROP_DEFINITIONS } from '@/game-data/crop/crop-definitions';
import {
    canPlantCropOnLand, createCrop, getCropYield,
    hasWholeGold, isCropKind, isCashCropMature, isCropProductionPaid,
    prepareCropDevelopment, prepareCropMaintenance, prepareCropProduction,
} from '@/game-data/crop/crop-functions';
import { quoteSale } from '@/game-data/market/farmgate';
import { tenthsToYield } from '@/game-data/yield/calculate-yield';
import { addCurrency, canAffordCurrency, currencyToSilver, subCurrency } from '@/game-data/money/calculate-money';
import { advanceWorldTime } from '@/game-data/time/advance-time';
import { Child, GameState, QUARTERLY_TUITION_COST } from '@/game-data/types';
import {
    CLEARING_COST_GOLD,
    IRRIGATION_COST_GOLD,
} from '@/game-data/land/land-data';
import {
    canClearLand,
    checkIrrigationPurchase,
    clearLand,
    createStartingLandMap,
    irrigateLand,
} from '@/game-data/land/land-functions';
import {
    accrueLoanForYear,
    canUseLandAsCollateral,
    carryOverLoan as transitionLoanCarryOver,
    createLoan,
} from '@/game-data/loan/loan-functions';

const initialState: Pick<
    GameState,
    | 'year'
    | 'quarter'
    | 'month'
    | 'wallet'
    | 'bank'
    | 'lands'
    | 'unownedLands'
    | 'loans'
    | 'children'
    | 'crops'
    | 'cropPlantingHistory'
    | 'produceInventory'
    | 'hasActiveGame'
> = {
    year: 1,
    quarter: 1,
    month: 1,
    wallet: { gold: 20, silver: 0 },
    bank: { gold: 0, silver: 0 },
    lands: [],
    unownedLands: [],
    loans: [],
    children: [],
    crops: [],
    cropPlantingHistory: [],
    produceInventory: createProduceInventory(),
    hasActiveGame: false,
};

export const getTimeAdvanceBlockReason = (
    state: Pick<GameState, 'children' | 'loans'>
) => {
    const unresolved = state.children.some(childNeedsQuarterlyTuitionDecision);
    if (unresolved) {
        return 'Pay tuition or opt out for each eligible adult child before advancing time.';
    }
    if (state.loans.some((loan) => loan.status === 'pending')) {
        return 'Repay or carry over every loan before advancing to the next year.';
    }
    return null;
};

export const useGameStore = create<GameState>((set, get) => ({
    ...initialState,

    // GAME LIFECYCLE
    startNewGame: () =>
        set({
            ...initialState,
            wallet: { ...initialState.wallet },
            bank: { ...initialState.bank },
            ...createStartingLandMap(),
            loans: [],
            children: [createChild(), createChild()],
            crops: [],
            cropPlantingHistory: [],
            produceInventory: createProduceInventory(),
            hasActiveGame: true,
        }),

    // TIME (actions)
    advanceWorldTime: () => set((state) => {
        const blockReason = getTimeAdvanceBlockReason(state);
        if (blockReason) return state;

        if (state.month === 12) {
            const loans = state.loans.map((loan) => accrueLoanForYear(loan, state.year));
            const createdDecision = loans.some((loan, index) => loan !== state.loans[index]);
            if (createdDecision) return { ...state, loans };
        }

        return {
            ...state,
            ...advanceWorldTime(state)
        };
    }),

    // MONEY (actions)
    earn: (amount) => set((state) => ({
        ...state,
        wallet: addCurrency(state.wallet, amount),
    })),
    spend: (amount) => {
        const { wallet } = get();
        const next = subCurrency(wallet, amount);

        if (next.gold < 0 || (next.gold === 0 && next.silver < 0)) return false;

        set({ wallet: next });
        return true;
    },
    deposit: (amount) => set((state) => ({
        ...state,
        bank: addCurrency(state.bank, amount),
    })),
    withdraw: (amount) => {
        const { bank } = get();
        const next = subCurrency(bank, amount);

        if (next.gold < 0 || (next.gold === 0 && next.silver < 0)) return false;

        set({ bank: next });
        return true;
    },

    // FAMILY (actions)
    initFamily: () => {
        set(() => ({
          children: [createChild(), createChild()],
        }));
    },
    addChild: (child: Child) => {
        set((state) => ({
            ...state,
            children: [...state.children, prepareChildForHousehold(child)],
        }));
    },
    removeChild: (childId: string) => {
        set((state) => ({
            ...state,
            children: state.children.filter((c) => c.id !== childId),
        }));
    },
    payChildTuition: (childId: Child["id"]) => {
        set((state) => {
            const child = state.children.find((item) => item.id === childId);
            if (!child || !childNeedsQuarterlyTuitionDecision(child)) {
                return state;
            }

            const nextWallet = subCurrency(state.wallet, QUARTERLY_TUITION_COST);
            if (nextWallet.gold < 0 || nextWallet.silver < 0) return state;

            return {
                ...state,
                wallet: nextWallet,
                children: updateChildById(
                    state.children,
                    childId,
                    markChildTuitionPaid
                ),
            };
        });
    },
    optOutChildEducation: (childId: Child["id"]) => {
        set((state) => ({
            ...state,
            children: updateChildById(
                state.children,
                childId,
                transitionChildEducationOptOut
            ),
        }));
    },
    pauseChildEducation: (childId: Child["id"]) => {
        set((state) => ({
            ...state,
            children: updateChildById(state.children, childId, pauseChildEducation)
        }));
    },
    setChildLaborJob: (childId: Child["id"], laborJob: Child["laborJob"]) => {
        set((state) => ({
            ...state,
            children: updateChildById(state.children, childId, (c) =>
                setChildLaborJob(c, laborJob)
            ),
        }));
    },

    // LAND (actions)
    clearOwnedLand: (landId) => {
        let committed = false;

        set((state) => {
            const target = state.lands.find((land) => land.id === landId);
            if (!target || !canClearLand(target)) return state;

            const nextWallet = subCurrency(state.wallet, CLEARING_COST_GOLD);
            if (nextWallet.gold < 0 || nextWallet.silver < 0) return state;

            committed = true;
            return {
                ...state,
                wallet: nextWallet,
                lands: state.lands.map((land) =>
                    land.id === landId ? clearLand(land) : land
                ),
            };
        });

        return committed;
    },

    irrigateOwnedLand: (landId) => {
        let committed = false;

        set((state) => {
            const purchase = checkIrrigationPurchase(
                landId, state.lands, state.unownedLands, state.wallet,
            );
            if (!purchase.allowed) return state;

            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, IRRIGATION_COST_GOLD),
                lands: state.lands.map((land) =>
                    land.id === purchase.land.id ? irrigateLand(purchase.land) : land
                ),
            };
        });
        return committed;
    },

    // CROP (actions)
    startCropPlanting: (kind, landId) => {
        let committed = false;
        set((state) => {
            if (!isCropKind(kind)) return state;
            const land = state.lands.find((item) => item.id === landId);
            if (!land || !canPlantCropOnLand(kind, land)) return state;
            if (state.crops.some((crop) => crop.landId === landId)) return state;
            const cost = CROP_DEFINITIONS[kind].purchaseCost;
            if (!hasWholeGold(state.wallet, cost)) return state;
            const crop = createCrop(kind, landId, state.year, state.month);
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, cost),
                crops: [...state.crops, crop],
                cropPlantingHistory: [...state.cropPlantingHistory, { cropId: crop.id, kind, landId, year: state.year }],
            };
        });
        return committed;
    },

    fundCropDevelopment: (cropId, task) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop) return state;
            const land = state.lands.find((item) => item.id === crop.landId);
            const payment = prepareCropDevelopment(crop, task, land?.isIrrigated);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundCropMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop) return state;
            const payment = prepareCropMaintenance(crop);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundAllCoconutMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop || crop.kind !== "coconut") return state;
            const payment = prepareCoconutFullMaintenance(crop);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundAllFruitMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop || crop.kind !== "fruit") return state;
            const payment = prepareFruitFullMaintenance(crop);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundAllCacaoMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find(item => item.id === cropId);
            if (!crop || crop.kind !== "cacao") return state;
                const payment = prepareCacaoFullMaintenance(crop);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
                committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map(item => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundAllCoffeeMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop || crop.kind !== "coffee") return state;
            const payment = prepareCoffeeFullMaintenance(crop);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundAllRubberMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop || crop.kind !== "rubber") return state;
            const payment = prepareRubberFullMaintenance(crop);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundAllBananaMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop || crop.kind !== "banana") return state;
            const payment = prepareBananaFullMaintenance(crop);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundAllAbacaMaintenance: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop || crop.kind !== "abaca") return state;
            const payment = prepareAbacaMaintenance(crop, "all");
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    fundCropProduction: (cropId, task) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop) return state;
            const payment = prepareCropProduction(crop, task);
            if (!payment || !hasWholeGold(state.wallet, payment.cost)) return state;
            const collected = payment.collectedProduce;
            const calendar = { year: state.year, month: state.month };
            const produceInventory = collected
                ? addProduceToInventory(state.produceInventory, collected.kind, collected.quantity, calendar)
                : state.produceInventory;
            committed = true;
            return {
                ...state,
                produceInventory,
                wallet: subCurrency(state.wallet, payment.cost),
                crops: state.crops.map((item) => item.id === cropId ? payment.crop : item),
            };
        });
        return committed;
    },

    collectCropProduce: (cropId) => {
        let committed = false;
        set((state) => {
            const crop = state.crops.find((item) => item.id === cropId);
            if (!crop) return state;
            const calendar = { year: state.year, month: state.month };
            if (crop.kind === "coconut") {
                const adult = crop.lifecycle;
                if (adult.phase !== "adult" || !canCollectCoconut(adult)) return state;
                const quantity = coconutYield(adult);
                const produceInventory = addProduceToInventory(state.produceInventory, "coconut", quantity, calendar);
                committed = true;
                return {
                    ...state,
                    crops: state.crops.map((item) => item.id === cropId
                        ? { ...crop, lifecycle: finishAdultCycle("collected", quantity) } : item),
                    produceInventory,
                };
            }
            if (crop.kind === "fruit") {
                const adult = crop.lifecycle;
                if (adult.phase !== "adult" || !canCollectFruit(adult)) return state;
                const quantity = fruitYield(adult);
                const produceInventory = addProduceToInventory(state.produceInventory, "fruit", quantity, calendar);
                committed = true;
                return {
                    ...state,
                    crops: state.crops.map((item) => item.id === cropId
                        ? { ...crop, lifecycle: collectFruitCycle(quantity) } : item),
                    produceInventory,
                };
            }

            if (crop.kind === "rubber" || crop.kind === "coffee" || crop.kind === "cacao" || crop.kind === "banana" || crop.kind === "abaca") return state;
            if (!isCashCropMature(crop) || !isCropProductionPaid(crop)) return state;
            const produceInventory = addProduceToInventory(state.produceInventory, crop.kind, getCropYield(crop), calendar);
            committed = true;
            return {
                ...state,
                crops: state.crops.filter((item) => item.id !== cropId),
                produceInventory,
            };
        });
        return committed;
    },

    sellHeldProduce: (draft, reviewed) => {
        let committed = false;
        set(state => {
            const quote = quoteSale(state.produceInventory, state.year, state.quarter, draft);
            if (!quote || quote.lines.some(row => reviewed[row.kind] !== row.rate)) return state;
            let inventory = state.produceInventory;
            for (const { kind, count } of quote.lines) {
                const next = removeProduceFromInventory(inventory, kind, tenthsToYield(count));
                if (!next.ok) return state;
                inventory = next.inventory;
            }
            const wallet = addCurrency(state.wallet, quote.payout);
            if (!Number.isSafeInteger(currencyToSilver(wallet))) return state;
            committed = true;
            return { produceInventory: inventory, wallet };
        });
        return committed;
    },

    // LOAN (actions)
    takeLandLoan: (landId) => {
        let committed = false;
        set((state) => {
            const land = state.lands.find((item) => item.id === landId);
            if (!land || !canUseLandAsCollateral(state.loans, landId)) return state;

            const loan = createLoan(land, state.year);
            committed = true;
            return {
                ...state,
                wallet: addCurrency(state.wallet, loan.outstandingBalance),
                loans: [...state.loans, loan],
            };
        });
        return committed;
    },

    repayLoan: (loanId) => {
        let committed = false;
        set((state) => {
            const loan = state.loans.find((item) => item.id === loanId);
            if (!loan || loan.status !== 'pending') return state;
            if (!canAffordCurrency(state.wallet, loan.outstandingBalance)) return state;

            committed = true;
            return {
                ...state,
                wallet: subCurrency(state.wallet, loan.outstandingBalance),
                loans: state.loans.filter((item) => item.id !== loanId),
            };
        });
        return committed;
    },

    carryOverLoan: (loanId) => {
        let committed = false;
        set((state) => {
            const loan = state.loans.find((item) => item.id === loanId);
            if (!loan || loan.status !== 'pending') return state;

            committed = true;
            return {
                ...state,
                loans: state.loans.map((item) =>
                    item.id === loanId ? transitionLoanCarryOver(item) : item
                ),
            };
        });
        return committed;
    },

    // RESET ALL
    resetAll: () => get().startNewGame(),
}));
