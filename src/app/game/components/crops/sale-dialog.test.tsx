import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createProduceInventory } from "@/game-data/crop/produce-functions";
import { makeYield } from "@/game-data/yield/calculate-yield";
import { SaleDialog } from "./sale-dialog";

const fixture = {
  year: 1,
  quarter: 1,
  produceInventory: {
    ...createProduceInventory(),
    banana: [{ year: 1, month: 2, quantity: makeYield(0, 1) }],
    rice: [
      { year: 1, month: 1, quantity: makeYield(2, 3) },
      { year: 1, month: 2, quantity: makeYield(1, 2) },
    ],
  },
  sellHeldProduce: vi.fn(),
};
vi.mock("@/state/game-state", () => ({
  useGameStore: (selector: (state: typeof fixture) => unknown) => selector(fixture),
}));

it("starts at full stock with one labeled range per stocked crop and an exact preview", () => {
  const html = renderToStaticMarkup(<SaleDialog onDismiss={vi.fn()} />);
  const sliders = html.match(/<input[^>]*>/g);
  expect(sliders).toHaveLength(2);
  expect(sliders?.[0]).toContain('aria-label="Banana"');
  expect(sliders?.[1]).toContain('aria-label="Rice"');
  for (const [index, max] of [1, 35].entries()) {
    for (const attr of ['type="range"', 'min="0"', 'step="1"', `max="${max}"`, `value="${max}"`]) {
      expect(sliders?.[index]).toContain(attr);
    }
  }
  expect(html).toContain("3.5 of 3.5 tons");
  expect(html).toContain("25 silver/ton");
  expect(html).toContain("2.5 silver");
  expect(html).toContain("Total payout: 14 gold 2 silver");
  expect(html).toContain("Reset to all");
  expect(html).toContain("Cancel");
  expect(html).toContain("Sell selected produce");
  expect(fixture.sellHeldProduce).not.toHaveBeenCalled();
});
