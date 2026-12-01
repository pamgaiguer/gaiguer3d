export type PricingInput = {
  pricePerKg: number; grams: number; hours: number; pieces: number;
  watts: number; tariff: number; printerPrice: number; lifetimeHours: number;
  failurePercent: number; laborMinutes: number; hourlyRate: number;
  componentsCost: number; fixedCost: number; packaging: number; shipping: number;
  shippingMode: "passThrough" | "cost";
  profitMode: "percent" | "fixed" | "margin"; profit: number; feePercent: number;
};

export const defaultPricing: PricingInput = {
  pricePerKg: 0, grams: 0, hours: 0, pieces: 1,
  watts: 0, tariff: 0, printerPrice: 0, lifetimeHours: 5000,
  failurePercent: 0, laborMinutes: 0, hourlyRate: 0,
  componentsCost: 0, fixedCost: 0, packaging: 0, shipping: 0, shippingMode: "passThrough",
  profitMode: "percent", profit: 30, feePercent: 0,
};

export function calculatePricing(input: PricingInput) {
  for (const value of Object.values(input)) {
    if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) {
      throw new Error("Informe valores finitos e não negativos.");
    }
  }
  if (!Number.isInteger(input.pieces) || input.pieces < 1) throw new Error("Informe uma quantidade inteira de peças maior que zero.");
  if (input.lifetimeHours <= 0) throw new Error("A vida útil deve ser maior que zero.");
  if (input.failurePercent >= 100 || input.feePercent >= 100) throw new Error("Falhas e taxas devem ser menores que 100%.");
  if (input.profitMode === "margin" && input.feePercent + input.profit >= 100) throw new Error("Margem e taxas somadas devem ser menores que 100%.");
  const filament = input.pricePerKg * input.grams / 1000 / input.pieces;
  const energy = input.watts * input.hours / 1000 * input.tariff / input.pieces;
  const wear = input.printerPrice / input.lifetimeHours * input.hours / input.pieces;
  const base = filament + energy + wear;
  const failures = base * input.failurePercent / (100 - input.failurePercent);
  const labor = input.laborMinutes / 60 * input.hourlyRate / input.pieces;
  const cost = base + failures + labor + (input.componentsCost ?? 0) + input.fixedCost + input.packaging
    + (input.shippingMode === "cost" ? input.shipping : 0);
  // "margin": profit is a share of the final price, like fees: price = cost / (1 - (fee + margin)).
  const desiredProfit = input.profitMode === "percent" ? cost * input.profit / 100 : input.profitMode === "fixed" ? input.profit : 0;
  const priceShare = input.profitMode === "margin" ? input.feePercent + input.profit : input.feePercent;
  const passThrough = input.shippingMode === "passThrough" ? input.shipping : 0;
  // Recover fees on freight too, without adding a markup to passed-through freight.
  const rawPrice = (cost + desiredProfit + passThrough) / (1 - priceShare / 100);
  const price = Math.ceil(Number((rawPrice * 100).toFixed(6))) / 100;
  const fees = price * input.feePercent / 100;
  const netProfit = price - fees - cost - passThrough;
  const margin = price > 0 ? netProfit / price * 100 : 0;
  const result = { filament, energy, wear, failures, labor, cost, price, fees, netProfit, margin, passThrough };
  if (Object.values(result).some(value => !Number.isFinite(value))) throw new Error("Os valores informados excedem o limite do cálculo.");
  return result;
}
