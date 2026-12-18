import type { CropCalendar, CropKind, HeldProduce, ProduceInventory } from "./crop-types";
import type { Yield } from "../yield/yield-types";
import { addYield, compareYield, makeYield, normalizeYield, subYield } from "../yield/calculate-yield";

export function createProduceInventory(): ProduceInventory {
  return {
    abaca: [], banana: [], coffee: [], cacao: [], rice: [],
    corn: [], coconut: [], fruit: [], rubber: [],
  };
}

export function totalProduce(groups: readonly HeldProduce[]): Yield {
  return groups.reduce((sum, group) => addYield(sum, group.quantity), makeYield(0));
}

function checkedQuantity(value: Yield): Yield {
  const quantity = normalizeYield(value);
  if (compareYield(quantity, makeYield(0)) < 0) {
    throw new RangeError("Produce quantity cannot be negative");
  }
  return quantity;
}

export function addProduceToInventory(
  inventory: Readonly<ProduceInventory>, kind: CropKind,
  value: Yield, { year, month }: CropCalendar,
): ProduceInventory {
  const quantity = checkedQuantity(value);
  if (compareYield(quantity, makeYield(0)) === 0) return inventory;

  const groups = [...inventory[kind]];
  addYield(totalProduce(groups), quantity); // Validate the combined total.
  const i = groups.findIndex(g => g.year === year && g.month === month);
  if (i >= 0) {
    groups[i] = { year, month, quantity: addYield(groups[i].quantity, quantity) };
  } else {
    groups.push({ year, month, quantity });
    groups.sort((a, b) => a.year - b.year || a.month - b.month);
  }
  return { ...inventory, [kind]: groups };
}

export function removeProduceFromInventory(
  inventory: Readonly<ProduceInventory>, kind: CropKind, value: Yield,
): { ok: false } | { ok: true; inventory: ProduceInventory } {
  let remaining = checkedQuantity(value);
  const zero = makeYield(0);
  if (compareYield(remaining, zero) === 0) return { ok: true, inventory };
  if (compareYield(remaining, totalProduce(inventory[kind])) > 0) {
    return { ok: false };
  }

  const kept: HeldProduce[] = [];
  for (const group of inventory[kind]) {
    if (compareYield(remaining, zero) === 0) {
      kept.push(group);
    } else if (compareYield(remaining, group.quantity) >= 0) {
      remaining = subYield(remaining, group.quantity);
    } else {
      kept.push({ ...group, quantity: subYield(group.quantity, remaining) });
      remaining = zero;
    }
  }
  return { ok: true, inventory: { ...inventory, [kind]: kept } };
}
