import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createProduceInventory } from "@/game-data/crop/produce-functions";
import { makeYield } from "@/game-data/yield/calculate-yield";
import { ProduceInventory } from "./produce-inventory";

const fixture = { produceInventory: createProduceInventory() };
vi.mock("@/state/game-state", () => ({
  useGameStore: (selector: (state: typeof fixture) => unknown) => selector(fixture),
}));

it("disables sales when inventory is empty", () => {
  fixture.produceInventory = createProduceInventory();
  const html = renderToStaticMarkup(<ProduceInventory />);
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Sell produce<\/button>/);
  expect(html).not.toContain("<dialog");
});

it("shows one summed Rice row, keeps empty crops visible and enables sales", () => {
  fixture.produceInventory = {
    ...createProduceInventory(),
    rice: [
      { year: 1, month: 1, quantity: makeYield(2, 3) },
      { year: 1, month: 2, quantity: makeYield(1, 2) },
    ],
  };
  const html = renderToStaticMarkup(<ProduceInventory />);
  expect(html.match(/Rice/g)).toHaveLength(1);
  expect(html).toContain("Rice</dt><dd>3.5 produce units</dd>");
  expect(html.match(/<dd>0 produce units<\/dd>/g)).toHaveLength(8);
  expect(html).toContain(">Sell produce</button>");
  expect(html).not.toContain('disabled=""');
});
