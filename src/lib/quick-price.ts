import { calculatePricing, defaultPricing, type PricingInput } from "./pricing.ts";
import { combinePlates, type SlicedPlate } from "./bambu-import.ts";

type PricedFilament = { material: string; finish?: string; pricePerKg?: number | null };
type NamedProduct = { id: string; name: string };

// Pam's A1 parameters: 110 W, R$ 0,95/kWh, printer paid off in 5.000 h, 30% margin on the sale price.
export const quickDefaults: PricingInput = {
  ...defaultPricing, printerPrice: 5200, watts: 110, tariff: 0.95, lifetimeHours: 5000,
  pricePerKg: 120, profitMode: "margin", profit: 30, packaging: 0,
};

export const quickLabor = 8;
// Fair venue commission, charged on the sale price: added on top so it does not come out of the profit.
export const quickFee = 15;

export const normalizeName = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function nameFromFile(fileName: string) {
  const base = fileName.replace(/\.gcode\.3mf$|\.3mf$|\.gcode$/i, "").replace(/[_+\-.]+/g, " ").replace(/\s+/g, " ").trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "Produto sem nome";
}

export function findProduct<T extends NamedProduct>(products: T[], name: string) {
  const key = normalizeName(name);
  return key ? products.find(product => normalizeName(product.name) === key) : undefined;
}

// Price per kg for one material type: average of registered filaments of that type with a price, else the fallback.
function materialPrice(type: string, filaments: PricedFilament[], fallback: number) {
  const key = normalizeName(type);
  const matches = filaments.filter(item => item.pricePerKg != null && item.pricePerKg > 0 && (normalizeName(item.material) === key || normalizeName(`${item.material} ${item.finish ?? ""}`) === key));
  return matches.length ? matches.reduce((sum, item) => sum + item.pricePerKg!, 0) / matches.length : fallback;
}

// Rounds to the nearest R$ 10 (ending 1-4 goes down, 5-9 goes up), but never below cost plus the venue fee.
export function roundPrice(price: number, cost: number, feePercent: number) {
  const tens = Math.max(10, Math.round(Math.round(price) / 10) * 10);
  const breakEven = cost / (1 - feePercent / 100);
  return tens >= breakEven ? tens : Math.ceil(price / 10) * 10;
}

export function quickPrice(plates: SlicedPlate[], filaments: PricedFilament[], options: { pieces?: number; componentsCost?: number; laborPerPiece?: number; feePercent?: number; marginPercent?: number; roundUp?: boolean; base?: PricingInput } = {}) {
  const base = { ...(options.base ?? quickDefaults), ...(options.marginPercent === undefined ? {} : { profitMode: "margin" as const, profit: options.marginPercent }) };
  const all = combinePlates(plates);
  if (all.grams === undefined || all.hours === undefined) throw new Error("O arquivo não tem peso e tempo de todas as placas.");
  const weighed = all.materials.filter(material => material.grams !== undefined);
  const materialGrams = weighed.reduce((sum, material) => sum + material.grams!, 0);
  const pricePerKg = weighed.length && Math.abs(materialGrams - all.grams) <= Math.max(.1, all.grams * .001)
    ? weighed.reduce((sum, material) => sum + materialPrice(material.type, filaments, base.pricePerKg) * material.grams!, 0) / materialGrams
    : base.pricePerKg;
  const pieces = options.pieces ?? 1;
  const labor = options.laborPerPiece ?? quickLabor;
  // Labor per piece (glue, assembly, support removal) stored as 1 h/piece at that rate, so the calculator shows it.
  const input: PricingInput = { ...base, pricePerKg, grams: all.grams, hours: all.hours, pieces, componentsCost: options.componentsCost ?? 0, laborMinutes: labor > 0 ? 60 * pieces : 0, hourlyRate: labor, feePercent: options.feePercent ?? quickFee };
  const result = calculatePricing(input);
  const salePrice = options.roundUp ? roundPrice(result.price, result.cost, input.feePercent) : result.price;
  return { input, result, costPrice: Math.round(result.cost * 100) / 100, salePrice, materials: all.materials };
}

// A kit sells several items together: their unit costs are summed, then profit and fee apply once.
export function kitPrice(costs: number[], options: { feePercent?: number; marginPercent?: number; roundUp?: boolean; base?: PricingInput } = {}) {
  const base = { ...(options.base ?? quickDefaults), ...(options.marginPercent === undefined ? {} : { profitMode: "margin" as const, profit: options.marginPercent }) };
  if (!costs.length) throw new Error("Escolha os itens do kit.");
  const input: PricingInput = { ...defaultPricing, profitMode: base.profitMode, profit: base.profit, feePercent: options.feePercent ?? quickFee, fixedCost: Math.round(costs.reduce((sum, cost) => sum + cost, 0) * 100) / 100 };
  const result = calculatePricing(input);
  return { input, result, costPrice: Math.round(result.cost * 100) / 100, salePrice: options.roundUp ? roundPrice(result.price, result.cost, input.feePercent) : result.price };
}
