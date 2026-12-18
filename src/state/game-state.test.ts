import { createProduceInventory } from "@/game-data/crop/produce-functions";
import { makeYield } from "@/game-data/yield/calculate-yield";
import { beforeEach, describe, expect, it } from "vitest";
import { LAND_PRESETS } from "@/game-data/land/land-data";
import { checkIrrigationPurchase, createLand, getLandMap } from "@/game-data/land/land-functions";
import { LAND_ORIGINS } from "@/game-data/land/land-types";
import type { Child } from "@/game-data/types";
import { useGameStore } from "./game-state";

const makeAdultChild = (
  overrides: Partial<Child> = {}
): Child => ({
  id: "adult-1",
  stage: "adult_child",
  gender: "female",
  maturity: { timeTokens: 20, timeTokensMax: 20 },
  profession: "agriculturist",
  education: { progress: 1, progressMax: 4 },
  tuitionDecision: "pending",
  isStudying: false,
  laborJob: null,
  ...overrides,
});

describe("game lifecycle", () => {
  beforeEach(() => {
    useGameStore.setState({
      year: 1,
      quarter: 1,
      month: 1,
      wallet: { gold: 20, silver: 0 },
      bank: { gold: 0, silver: 0 },
      lands: [],
      unownedLands: [],
      loans: [],
      children: [],
      hasActiveGame: false,
    });
  });

  it("boots with deterministic data and no active game", () => {
    const initialState = useGameStore.getInitialState();
    expect(initialState.produceInventory).toEqual(createProduceInventory());
    expect(initialState).toMatchObject({
      year: 1,
      quarter: 1,
      month: 1,
      wallet: { gold: 20, silver: 0 },
      bank: { gold: 0, silver: 0 },
      lands: [],
      unownedLands: [],
      loans: [],
      children: [],
      hasActiveGame: false,
    });
  });

  it("starts a complete active game with 20 gold", () => {
    useGameStore.getState().startNewGame();
    const state = useGameStore.getState();

    expect(state).toMatchObject({
      year: 1,
      quarter: 1,
      month: 1,
      wallet: { gold: 20, silver: 0 },
      bank: { gold: 0, silver: 0 },
      hasActiveGame: true,
    });
    expect(state.lands).toMatchObject([
      { coordinate: "A1", origin: "foothills", isCleared: true, isIrrigated: false },
      { coordinate: "A2", origin: "plains", isCleared: true, isIrrigated: false },
      { coordinate: "A3", origin: "riverlands", isCleared: true, isIrrigated: true },
    ]);
    expect(state.unownedLands).toHaveLength(27);
    const board = [...state.lands, ...state.unownedLands];
    expect(new Set(board.map((land) => land.coordinate)).size).toBe(30);
    expect(state.children).toHaveLength(2);
    expect(new Set(state.lands.map((land) => land.id)).size).toBe(3);
    expect(new Set(state.children.map((child) => child.id)).size).toBe(2);
  });

  it("replaces randomized entities when starting another game", () => {
    useGameStore.getState().startNewGame();
    const firstInventory = useGameStore.getState().produceInventory;
    const firstLandIds = useGameStore.getState().lands.map((land) => land.id);
    const firstChildIds = useGameStore.getState().children.map((child) => child.id);

    useGameStore.setState({
      produceInventory: { ...createProduceInventory(), rice: [{ year: 1, month: 1, quantity: makeYield(2, 3) }], rubber: [{ year: 1, month: 1, quantity: makeYield(1) }] },
      year: 7,
      wallet: { gold: 3, silver: 4 },
    });
    useGameStore.getState().startNewGame();
    const state = useGameStore.getState();

    expect(state).toMatchObject({
      year: 1,
      wallet: { gold: 20, silver: 0 },
      hasActiveGame: true,
    });
    expect(state.produceInventory).toEqual(createProduceInventory());
    expect(state.produceInventory).not.toBe(firstInventory);
    expect(state.produceInventory).not.toBe(useGameStore.getInitialState().produceInventory);
    for (const kind of Object.keys(firstInventory) as (keyof typeof firstInventory)[]) {
      expect(state.produceInventory[kind]).not.toBe(firstInventory[kind]);
      expect(state.produceInventory[kind]).not.toBe(useGameStore.getInitialState().produceInventory[kind]);
    }
    expect(state.lands.map((land) => land.id)).not.toEqual(firstLandIds);
    expect(state.children.map((child) => child.id)).not.toEqual(firstChildIds);
  });
});

describe("adult-child education store actions", () => {
  beforeEach(() => {
    useGameStore.setState({
      year: 1,
      quarter: 1,
      month: 1,
      wallet: { gold: 8, silver: 0 },
      bank: { gold: 0, silver: 0 },
      lands: LAND_ORIGINS.map(createLand),
      loans: [],
      children: [makeAdultChild()],
      hasActiveGame: true,
    });
  });

  it("retains tuition and prevents another same-quarter payment after pause", () => {
    useGameStore.getState().payChildTuition("adult-1");
    expect(useGameStore.getState().wallet).toEqual({ gold: 4, silver: 0 });

    useGameStore.getState().pauseChildEducation("adult-1");
    expect(useGameStore.getState()).toMatchObject({
      wallet: { gold: 4, silver: 0 },
      children: [{
        tuitionDecision: "paid",
        isStudying: false,
      }],
    });

    useGameStore.getState().payChildTuition("adult-1");
    expect(useGameStore.getState()).toMatchObject({
      wallet: { gold: 4, silver: 0 },
      children: [{
        tuitionDecision: "paid",
        isStudying: false,
      }],
    });
  });

  it("does not charge when tuition is unaffordable", () => {
    useGameStore.setState({ wallet: { gold: 3, silver: 9 } });

    useGameStore.getState().payChildTuition("adult-1");

    expect(useGameStore.getState()).toMatchObject({
      wallet: { gold: 3, silver: 9 },
      children: [{
        tuitionDecision: "pending",
        isStudying: false,
      }],
    });
  });

  it("does not charge for an invalid child id", () => {
    useGameStore.getState().payChildTuition("missing");

    expect(useGameStore.getState().wallet).toEqual({ gold: 8, silver: 0 });
  });

  it("allows manual labor only after studies stop", () => {
    useGameStore.getState().payChildTuition("adult-1");
    useGameStore.getState().setChildLaborJob("adult-1", "laborer");
    expect(useGameStore.getState().children[0].laborJob).toBeNull();

    useGameStore.getState().pauseChildEducation("adult-1");
    useGameStore.getState().setChildLaborJob("adult-1", "laborer");
    expect(useGameStore.getState().children[0].laborJob).toBe("laborer");
  });

  it("allows a fresh paid start after the next-quarter reset", () => {
    useGameStore.setState({
      month: 3,
      quarter: 1,
      wallet: { gold: 4, silver: 0 },
      children: [makeAdultChild({
        tuitionDecision: "paid",
        isStudying: false,
      })],
    });

    useGameStore.getState().advanceWorldTime();

    const resetChild = useGameStore.getState().children[0];
    expect(resetChild.education?.progress).toBe(1);
    expect(resetChild.tuitionDecision).toBe("pending");
    expect(resetChild.isStudying).toBe(false);

    useGameStore.getState().payChildTuition(resetChild.id);
    expect(useGameStore.getState()).toMatchObject({
      wallet: { gold: 0, silver: 0 },
      children: [{
        tuitionDecision: "paid",
        isStudying: true,
      }],
    });
  });

  it("awards progress when study remains uninterrupted through quarter end", () => {
    useGameStore.setState({
      month: 3,
      quarter: 1,
      children: [makeAdultChild({
        tuitionDecision: "paid",
        isStudying: true,
      })],
    });

    useGameStore.getState().advanceWorldTime();

    expect(useGameStore.getState().children[0]).toMatchObject({
      education: { progress: 2, progressMax: 4 },
      tuitionDecision: "pending",
      isStudying: false,
    });
  });
});

describe("owned land store actions", () => {
  beforeEach(() => {
    useGameStore.setState({
      wallet: { gold: 0, silver: 0 },
      lands: [createLand("forestedPlains")],
      unownedLands: [],
      loans: [],
      hasActiveGame: true,
    });
  });

  it("resets to an active new game with fresh lands and children", () => {
    const beforeInventory = { ...createProduceInventory(), corn: [{ year: 1, month: 1, quantity: makeYield(3) }], fruit: [{ year: 1, month: 1, quantity: makeYield(2, 3) }] };
    useGameStore.getState().startNewGame();
    const beforeReset = useGameStore.getState();
    const beforeMap = getLandMap(beforeReset.lands, beforeReset.unownedLands);
    const beforeIds = new Set(beforeMap.map(({ land }) => land.id));
    const plains = beforeReset.lands.find((land) => land.coordinate === "A2")!;
    expect(beforeReset.irrigateOwnedLand(plains.id)).toBe(true);
    const developed = useGameStore.getState();
    const a2 = getLandMap(developed.lands, developed.unownedLands)
      .find(({ coordinate }) => coordinate === "A2");
    expect(a2?.land).toMatchObject({ id: plains.id, coordinate: "A2", isIrrigated: true });

    useGameStore.setState({ produceInventory: beforeInventory });

    useGameStore.getState().resetAll();

    const resetState = useGameStore.getState();
    expect(resetState.produceInventory).toEqual(createProduceInventory());
    expect(resetState.produceInventory).not.toBe(beforeInventory);
    for (const kind of Object.keys(beforeInventory) as (keyof typeof beforeInventory)[]) {
      expect(resetState.produceInventory[kind]).not.toBe(beforeInventory[kind]);
      expect(resetState.produceInventory[kind]).not.toBe(useGameStore.getInitialState().produceInventory[kind]);
    }
    expect(resetState.wallet).toEqual({ gold: 20, silver: 0 });
    expect(resetState.hasActiveGame).toBe(true);
    expect(resetState.lands.map((land) => land.coordinate)).toEqual(["A1", "A2", "A3"]);
    expect(resetState.lands.find((land) => land.coordinate === "A2")?.isIrrigated).toBe(false);
    expect(new Set(resetState.lands.map((land) => land.id)).size).toBe(3);
    expect(resetState.unownedLands).toHaveLength(27);
    const resetMap = getLandMap(resetState.lands, resetState.unownedLands);
    expect(resetMap).toHaveLength(30);
    expect(resetMap.map(({ coordinate }) => coordinate)).toEqual(beforeMap.map(({ coordinate }) => coordinate));
    expect(resetMap.every(({ land }) => !beforeIds.has(land.id))).toBe(true);
    expect(resetState.children).toHaveLength(2);
    expect(resetState.children.map((child) => child.id)).not.toEqual(
      beforeReset.children.map((child) => child.id),
    );

    resetState.lands.forEach((land) => {
      const expected = LAND_PRESETS[land.origin].initialState;
      expect(land).toEqual({
        ...expected,
        origin: land.origin,
        coordinate: land.coordinate,
        id: expect.any(String),
      });
      expect(land.currentValue).not.toBe(expected.currentValue);
    });
  });

  it("irrigates A5 after cleared A4 gains irrigation from A3", () => {
    const state = () => useGameStore.getState();
    state().startNewGame();
    const a3 = state().lands.find((land) => land.coordinate === "A3")!;
    const a4 = state().unownedLands.find((land) => land.coordinate === "A4")!;
    const a5 = state().unownedLands.find((land) => land.coordinate === "A5")!;
    useGameStore.setState({
      lands: [...state().lands, a4, a5],
      unownedLands: state().unownedLands.filter((land) => land !== a4 && land !== a5),
      wallet: { gold: 50, silver: 0 },
    });

    expect(state().clearOwnedLand(a4.id)).toBe(true);
    const cleared = state();
    expect(cleared.irrigateOwnedLand(a5.id)).toBe(false);
    expect(state()).toBe(cleared);

    expect(state().irrigateOwnedLand(a4.id)).toBe(true);
    expect(state().wallet).toEqual({ gold: 20, silver: 0 });
    const irrigatedA4 = state().lands.find((land) => land.id === a4.id);
    expect(irrigatedA4).toMatchObject({ coordinate: "A4", isIrrigated: true });

    expect(state().irrigateOwnedLand(a5.id)).toBe(true);
    expect(state().wallet).toEqual({ gold: 0, silver: 0 });
    expect(state().lands.find((land) => land.id === a5.id)).toMatchObject({
      coordinate: "A5",
      isCleared: true,
      isIrrigated: true,
      currentValue: { gold: 60, silver: 0 },
    });
    expect(state().lands.find((land) => land.id === a4.id)).toBe(irrigatedA4);
    expect(state().lands.find((land) => land.id === a3.id)).toBe(a3);
    expect(state().unownedLands).toBe(cleared.unownedLands);
  });

  it("uses rivers on either side of the ownership boundary and rejects diagonal access", () => {
    const state = () => useGameStore.getState();
    state().startNewGame();
    const a2 = state().lands.find((land) => land.coordinate === "A2")!;
    const b2 = state().unownedLands.find((land) => land.coordinate === "B2")!;
    useGameStore.setState({
      lands: [...state().lands, b2],
      unownedLands: state().unownedLands.filter((land) => land !== b2),
      wallet: { gold: 60, silver: 0 },
    });

    expect(state().irrigateOwnedLand(a2.id)).toBe(true);
    expect(state().irrigateOwnedLand(b2.id)).toBe(true);

    const target = { ...createLand("plains"), coordinate: "A4" } as const;
    const diagonalRiver = { ...createLand("riverlands"), coordinate: "B3" } as const;
    useGameStore.setState({ lands: [target], unownedLands: [diagonalRiver] });
    const before = state();
    expect(before.irrigateOwnedLand(target.id)).toBe(false);
    expect(state()).toBe(before);
  });

  it("rejects development and collateral actions on unowned parcels", () => {
    useGameStore.getState().startNewGame();
    const before = useGameStore.getState();
    const b2 = before.unownedLands.find((land) => land.coordinate === "B2")!;
    const b4 = before.unownedLands.find((land) => land.coordinate === "B4")!;

    expect(before.clearOwnedLand(b4.id)).toBe(false);
    expect(before.irrigateOwnedLand(b2.id)).toBe(false);
    expect(before.takeLandLoan(b2.id)).toBe(false);
    expect(useGameStore.getState()).toBe(before);
  });

  it("rejects an unknown parcel id without changing state", () => {
    useGameStore.setState({ wallet: { gold: 20, silver: 0 } });
    const before = useGameStore.getState();

    expect(before.clearOwnedLand("missing")).toBe(false);
    expect(before.irrigateOwnedLand("missing")).toBe(false);
    expect(useGameStore.getState()).toBe(before);
  });

  it("rejects clearing when funds are insufficient without changing state", () => {
    useGameStore.setState({ wallet: { gold: 9, silver: 9 } });
    const before = useGameStore.getState();
    const landId = before.lands[0].id;

    expect(before.clearOwnedLand(landId)).toBe(false);
    expect(useGameStore.getState().wallet).toBe(before.wallet);
    expect(useGameStore.getState().lands).toBe(before.lands);
  });

  it("rejects repeated clearing without changing collection references", () => {
    useGameStore.setState({ wallet: { gold: 20, silver: 0 } });
    const landId = useGameStore.getState().lands[0].id;
    expect(useGameStore.getState().clearOwnedLand(landId)).toBe(true);
    const before = useGameStore.getState();

    expect(before.clearOwnedLand(landId)).toBe(false);
    expect(useGameStore.getState().wallet).toBe(before.wallet);
    expect(useGameStore.getState().lands).toBe(before.lands);
  });

  it("charges exactly 20 gold once for irrigation beside a river", () => {
    const state = () => useGameStore.getState();
    state().startNewGame();
    const a2 = state().lands.find((land) => land.coordinate === "A2")!;
    useGameStore.setState({ wallet: { gold: 19, silver: 9 } });
    const short = state();
    expect(short.irrigateOwnedLand(a2.id)).toBe(false);
    expect(state()).toBe(short);

    useGameStore.setState({ wallet: { gold: 20, silver: 0 } });
    expect(state().irrigateOwnedLand(a2.id)).toBe(true);
    expect(state().wallet).toEqual({ gold: 0, silver: 0 });

    useGameStore.setState({ wallet: { gold: 20, silver: 0 } });
    const funded = state();
    expect(funded.irrigateOwnedLand(a2.id)).toBe(false);
    expect(state()).toBe(funded);
  });

  it("rejects irrigation on a standalone parcel without a board coordinate", () => {
    const land = createLand("plains");
    useGameStore.setState({
      wallet: { gold: 20, silver: 0 },
      lands: [land],
    });
    const before = useGameStore.getState();

    expect(before.irrigateOwnedLand(land.id)).toBe(false);
    expect(useGameStore.getState()).toBe(before);
  });

  it.each([
    ["foothills", false, { allowed: false, reason: "upland" }],
    ["forestedPlains", true, { allowed: false, reason: "uncleared" }],
    ["plains", false, { allowed: true }],
    ["riverlands", false, { allowed: false, reason: "already-irrigated" }],
  ] as const)(
    "enforces development eligibility for %s",
    (origin, canClear, irrigation) => {
      const clearTarget = createLand(origin);
      useGameStore.setState({
        wallet: { gold: 20, silver: 0 },
        lands: [clearTarget],
      });
      expect(useGameStore.getState().clearOwnedLand(clearTarget.id)).toBe(canClear);

      const irrigationTarget = { ...createLand(origin), coordinate: "A3" } as const;
      const river = { ...createLand("riverlands"), coordinate: "A4" } as const;
      useGameStore.setState({
        wallet: { gold: 20, silver: 0 },
        lands: [irrigationTarget, river],
        unownedLands: [],
      });
      const before = useGameStore.getState();
      expect(checkIrrigationPurchase(irrigationTarget.id, before.lands, before.unownedLands, before.wallet))
        .toMatchObject(irrigation);
      expect(before.irrigateOwnedLand(irrigationTarget.id)).toBe(irrigation.allowed);
      if (!irrigation.allowed) expect(useGameStore.getState()).toBe(before);
    },
  );
});

describe("land loan store actions", () => {
  beforeEach(() => {
    useGameStore.setState({
      year: 1,
      quarter: 4,
      month: 12,
      wallet: { gold: 0, silver: 0 },
      bank: { gold: 0, silver: 0 },
      lands: [createLand("plains"), createLand("riverlands")],
      loans: [],
      children: [],
      hasActiveGame: true,
    });
  });

  it("originates exactly one loan per parcel and credits the wallet atomically", () => {
    const landId = useGameStore.getState().lands[0].id;

    expect(useGameStore.getState().takeLandLoan(landId)).toBe(true);
    const borrowed = useGameStore.getState();
    expect(borrowed.wallet).toEqual({ gold: 20, silver: 0 });
    expect(borrowed.loans).toHaveLength(1);
    expect(borrowed.loans[0]).toMatchObject({
      collateralLandId: landId,
      outstandingBalance: { gold: 20, silver: 0 },
      originatedYear: 1,
      status: "active",
    });

    const wallet = borrowed.wallet;
    const loans = borrowed.loans;
    expect(borrowed.takeLandLoan(landId)).toBe(false);
    expect(useGameStore.getState().wallet).toBe(wallet);
    expect(useGameStore.getState().loans).toBe(loans);
  });

  it("accrues once on the first December attempt without ticking time or children", () => {
    const landId = useGameStore.getState().lands[0].id;
    useGameStore.getState().takeLandLoan(landId);
    const children = useGameStore.getState().children;

    useGameStore.getState().advanceWorldTime();
    const pending = useGameStore.getState();
    expect(pending).toMatchObject({ year: 1, quarter: 4, month: 12 });
    expect(pending.children).toBe(children);
    expect(pending.loans[0]).toMatchObject({
      outstandingBalance: { gold: 24, silver: 0 },
      lastAccruedYear: 1,
      status: "pending",
    });

    const loan = pending.loans[0];
    useGameStore.getState().advanceWorldTime();
    expect(useGameStore.getState().loans[0]).toBe(loan);
    expect(useGameStore.getState().month).toBe(12);
  });

  it("rejects unaffordable repayment and removes an affordable repaid loan", () => {
    const landId = useGameStore.getState().lands[0].id;
    useGameStore.getState().takeLandLoan(landId);
    useGameStore.getState().advanceWorldTime();
    useGameStore.setState({ wallet: { gold: 23, silver: 9 } });
    const before = useGameStore.getState();

    expect(before.repayLoan(before.loans[0].id)).toBe(false);
    expect(useGameStore.getState().wallet).toBe(before.wallet);
    expect(useGameStore.getState().loans).toBe(before.loans);

    useGameStore.setState({ wallet: { gold: 24, silver: 0 } });
    expect(useGameStore.getState().repayLoan(before.loans[0].id)).toBe(true);
    expect(useGameStore.getState()).toMatchObject({ wallet: { gold: 0, silver: 0 }, loans: [] });
  });

  it("carries over, advances to January, and compounds again next year", () => {
    const landId = useGameStore.getState().lands[0].id;
    useGameStore.getState().takeLandLoan(landId);
    useGameStore.getState().advanceWorldTime();
    const pending = useGameStore.getState().loans[0];

    expect(useGameStore.getState().carryOverLoan(pending.id)).toBe(true);
    const carried = useGameStore.getState().loans[0];
    expect(carried).toMatchObject({
      outstandingBalance: { gold: 24, silver: 0 },
      lastAccruedYear: 1,
      status: "active",
    });

    useGameStore.getState().advanceWorldTime();
    expect(useGameStore.getState()).toMatchObject({ year: 2, quarter: 1, month: 1 });
    useGameStore.setState({ quarter: 4, month: 12 });
    useGameStore.getState().advanceWorldTime();
    expect(useGameStore.getState().loans[0]).toMatchObject({
      outstandingBalance: { gold: 28, silver: 8 },
      lastAccruedYear: 2,
      status: "pending",
    });
  });

  it("keeps time blocked until every loan is resolved", () => {
    const [first, second] = useGameStore.getState().lands;
    useGameStore.getState().takeLandLoan(first.id);
    useGameStore.getState().takeLandLoan(second.id);
    useGameStore.getState().advanceWorldTime();
    const [firstLoan, secondLoan] = useGameStore.getState().loans;

    useGameStore.getState().carryOverLoan(firstLoan.id);
    useGameStore.getState().advanceWorldTime();
    expect(useGameStore.getState().month).toBe(12);
    useGameStore.getState().carryOverLoan(secondLoan.id);
    useGameStore.getState().advanceWorldTime();
    expect(useGameStore.getState()).toMatchObject({ year: 2, month: 1 });
  });

  it("keeps tuition ahead of loan accrual", () => {
    const landId = useGameStore.getState().lands[0].id;
    useGameStore.getState().takeLandLoan(landId);
    useGameStore.setState({ children: [makeAdultChild()] });
    const loan = useGameStore.getState().loans[0];

    useGameStore.getState().advanceWorldTime();
    expect(useGameStore.getState().loans[0]).toBe(loan);
    expect(useGameStore.getState().loans[0].status).toBe("active");
  });

  it("reset starts a new game without loans", () => {
    useGameStore.getState().takeLandLoan(useGameStore.getState().lands[0].id);
    useGameStore.getState().resetAll();
    expect(useGameStore.getState().loans).toEqual([]);
  });
});
