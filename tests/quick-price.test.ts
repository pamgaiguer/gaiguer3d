import test from "node:test";
import assert from "node:assert/strict";
import { quickPrice, nameFromFile, findProduct } from "../src/lib/quick-price.ts";

const lanterna = [
  { id: "1", grams: 93.7, hours: 15089 / 3600, materials: [{ id: "1", type: "PLA", color: "#F72323", grams: 93.7 }] },
  { id: "2", grams: 25.78, hours: 3806 / 3600, materials: [{ id: "2", type: "PETG", color: "#BCBCBC", grams: 25.78 }] },
  { id: "3", grams: 4.01, hours: 1240 / 3600, materials: [{ id: "3", type: "PLA", color: "#00BB31", grams: 4.01 }] },
];

test("nome do produto vem do arquivo", () => {
  assert.equal(nameFromFile("lanterna-natal.gcode.3mf"), "Lanterna natal");
  assert.equal(findProduct([{ id: "a", name: "Lanterna Natal" }], "lanterna_natal")?.id, "a");
  assert.equal(findProduct([{ id: "a", name: "Rose Earring" }], "Lanterna natal"), undefined);
});

test("soma todas as placas e usa preço do filamento cadastrado por tipo", () => {
  const fallback = quickPrice(lanterna, []);
  assert.equal(fallback.input.pricePerKg, 120);
  assert.ok(Math.abs(fallback.input.grams - 123.49) < 1e-8);
  const withPetg = quickPrice(lanterna, [{ material: "PETG", pricePerKg: 90 }]);
  const expected = (120 * (93.7 + 4.01) + 90 * 25.78) / 123.49;
  assert.ok(Math.abs(withPetg.input.pricePerKg - expected) < 1e-8);
  assert.ok(withPetg.salePrice < fallback.salePrice);
});

test("componentes, quantidade e arredondamento", () => {
  const one = quickPrice(lanterna, [], { componentsCost: 5 });
  const two = quickPrice(lanterna, [], { pieces: 2 });
  assert.ok(one.salePrice > quickPrice(lanterna, []).salePrice);
  assert.ok(two.salePrice < quickPrice(lanterna, []).salePrice);
  assert.equal(Number.isInteger(quickPrice(lanterna, [], { roundUp: true }).salePrice), true);
});

test("arquivo sem peso ou tempo é recusado", () => {
  assert.throws(() => quickPrice([{ id: "1", hours: 1, materials: [] }], []));
});

test("mão de obra padrão de R$ 8 por peça, independente da quantidade", () => {
  assert.equal(quickPrice(lanterna, []).result.labor, 8);
  assert.equal(quickPrice(lanterna, [], { pieces: 3 }).result.labor, 8);
  assert.equal(quickPrice(lanterna, [], { laborPerPiece: 0 }).result.labor, 0);
});

test("preço = custo / (1 - (15% do local + 30% de margem)): margem líquida fica em 30%", async () => {
  const { kitPrice } = await import("../src/lib/quick-price.ts");
  const withFee = quickPrice(lanterna, []);
  assert.ok(Math.abs(withFee.result.margin - 30) < 0.1);
  assert.ok(Math.abs(withFee.result.price - Math.ceil(withFee.result.cost / 0.55 * 100) / 100) < 1e-9);
  assert.ok(Math.abs(quickPrice(lanterna, [], { marginPercent: 20 }).result.margin - 20) < 0.1);
  assert.ok(Math.abs(withFee.result.fees - withFee.salePrice * 0.15) < 1e-9);
  const kit = kitPrice([10, 20]);
  assert.equal(kit.costPrice, 30); assert.ok(Math.abs(kit.salePrice - Math.ceil(30 / (1 - 0.45) * 100) / 100) < 1e-9);
});

test("arredonda para a dezena: 1-4 desce, 5-9 sobe, nunca abaixo do custo + taxa", async () => {
  const { roundPrice } = await import("../src/lib/quick-price.ts");
  assert.equal(roundPrice(31, 10, 15), 30); assert.equal(roundPrice(34.2, 10, 15), 30);
  assert.equal(roundPrice(35, 10, 15), 40); assert.equal(roundPrice(38.5, 10, 15), 40);
  assert.equal(roundPrice(40, 10, 15), 40); assert.equal(roundPrice(13, 5, 15), 10);
  assert.equal(roundPrice(4, 1, 15), 10);
  assert.equal(roundPrice(14, 9, 15), 20); // 10 ficaria abaixo de 9 / 0,85 = 10,59
});
