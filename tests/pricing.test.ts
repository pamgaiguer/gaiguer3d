import test from "node:test";
import assert from "node:assert/strict";
import { calculatePricing, defaultPricing } from "../src/lib/pricing.ts";

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.000001, `${actual} != ${expected}`);
test("100 de custo e 30% de acréscimo resultam em 130 e margem de 23,08%", () => {
  const result = calculatePricing({ ...defaultPricing, pricePerKg: 100, grams: 1000 });
  close(result.cost, 100); close(result.price, 130); close(result.margin, 30 / 130 * 100);
});
test("divide impressão e trabalho pelo lote, mas mantém embalagem por peça", () => {
  const result = calculatePricing({ ...defaultPricing, pricePerKg: 100, grams: 200, hours: 10, pieces: 2, watts: 100, tariff: 1, printerPrice: 1000, lifetimeHours: 1000, laborMinutes: 60, hourlyRate: 20, packaging: 3 });
  close(result.filament, 10); close(result.energy, .5); close(result.wear, 5); close(result.labor, 10); close(result.cost, 28.5);
});
test("reserva de falha usa tentativas perdidas", () => {
  const result = calculatePricing({ ...defaultPricing, pricePerKg: 90, grams: 1000, failurePercent: 10, packaging: 5 });
  close(result.failures, 10); close(result.cost, 105);
});
test("frete repassado recupera taxas sem receber lucro", () => {
  const result = calculatePricing({ ...defaultPricing, fixedCost: 100, shipping: 20, feePercent: 10 });
  close(result.price, 166.67); assert.ok(result.netProfit >= 30 && result.netProfit < 30.01);
});
test("frete como custo recebe acréscimo e lucro fixo funciona", () => {
  close(calculatePricing({ ...defaultPricing, fixedCost: 100, shipping: 20, shippingMode: "cost" }).price, 156);
  close(calculatePricing({ ...defaultPricing, fixedCost: 100, profitMode: "fixed", profit: 12 }).price, 112);
});
test("rejeita divisores inválidos, negativos e números não finitos", () => {
  for (const patch of [{ pieces: 0 }, { pieces: 1.5 }, { lifetimeHours: 0 }, { failurePercent: 100 }, { feePercent: 100 }, { grams: -1 }, { grams: NaN }, { hours: Infinity }]) {
    assert.throws(() => calculatePricing({ ...defaultPricing, ...patch }));
  }
});
test("custo zero tem margem zero", () => close(calculatePricing(defaultPricing).margin, 0));

test("arredondamento não adiciona um centavo por erro de ponto flutuante", () => {
  close(calculatePricing({ ...defaultPricing, fixedCost: 1.1, profit: 0 }).price, 1.1);
  close(calculatePricing({ ...defaultPricing, fixedCost: 1.101, profit: 0 }).price, 1.11);
});

test("LED por produto e montagem do lote não recebem reserva de falhas de impressão", () => {
  const result = calculatePricing({ ...defaultPricing, grams: 200, pricePerKg: 100, pieces: 2, failurePercent: 20, componentsCost: 8, laborMinutes: 30, hourlyRate: 40, profit: 35 });
  close(result.failures, 2.5); close(result.labor, 10); close(result.cost, 30.5); close(result.price, 41.18);
});

test("margem sobre o preço: preço = custo / (1 - (taxa + margem))", () => {
  const result = calculatePricing({ ...defaultPricing, fixedCost: 55, profitMode: "margin", profit: 30, feePercent: 15 });
  assert.equal(result.price, 100);
  assert.ok(Math.abs(result.margin - 30) < 1e-9);
  assert.throws(() => calculatePricing({ ...defaultPricing, fixedCost: 1, profitMode: "margin", profit: 90, feePercent: 10 }));
});
