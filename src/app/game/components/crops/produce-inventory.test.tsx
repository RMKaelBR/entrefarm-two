import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createProduceInventory } from "@/game-data/crop/produce-functions";
import { makeYield } from "@/game-data/yield/calculate-yield";
import { ProduceInventory } from "./produce-inventory";

vi.mock("@/state/game-state", () => ({
  useGameStore: () => ({
    ...createProduceInventory(),
    rice: [
      { year: 1, month: 1, quantity: makeYield(2, 3) },
      { year: 1, month: 2, quantity: makeYield(1, 2) },
    ],
  }),
}));

it("shows one summed Rice row and keeps empty crops visible", () => {
  const html = renderToStaticMarkup(<ProduceInventory />);
  expect(html.match(/Rice/g)).toHaveLength(1);
  expect(html).toContain("Rice</dt><dd>3.5 produce units</dd>");
  expect(html.match(/<dd>0 produce units<\/dd>/g)).toHaveLength(8);
});
