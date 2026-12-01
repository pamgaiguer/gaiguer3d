"use client";

import { BambuImport } from "./bambu-import";
import { useRef, useState } from "react";
import { calculatePricing, defaultPricing, type PricingInput } from "@/lib/pricing";
import { filamentLabel, type Filament } from "./filaments";

type Product = { id: string; name: string; filamentId?: string; pricing?: PricingInput };
type NumericKey = { [K in keyof PricingInput]: PricingInput[K] extends number ? K : never }[keyof PricingInput];
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PricingCalculator({ products, filaments, onApply }: {
  products: Product[]; filaments: Filament[];
  onApply: (id: string, data: { costPrice: number; salePrice: number; pricing: PricingInput; filamentId: string }) => Promise<void>;
}) {
  const [input, setInput] = useState<PricingInput>({ ...defaultPricing });
  const [productId, setProductId] = useState("");
  const [filamentId, setFilamentId] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState("");
  function change(patch: Partial<PricingInput>) { setInput(old => ({ ...old, ...patch })); setMessage(""); }
  function selectProduct(id: string) {
    const product = products.find(item => item.id === id);
    const filament = filaments.find(item => item.id === product?.filamentId);
    setProductId(id); setFilamentId(product?.filamentId || ""); setMessage("");
    setInput({ ...defaultPricing, pricePerKg: filament?.pricePerKg ?? 0, ...product?.pricing });
  }
  let result: ReturnType<typeof calculatePricing> | undefined;
  let error = "";
  try { result = calculatePricing(input); } catch (cause) { error = cause instanceof Error ? cause.message : "Confira os valores."; }
  function field(key: NumericKey, label: string, note?: string) {
    return <label key={key}>{label}<input type="number" required min={key === "pieces" || key === "lifetimeHours" ? 1 : 0} max={key === "feePercent" || key === "failurePercent" ? 99.99 : undefined} step={key === "pieces" ? 1 : "any"} value={Number.isNaN(input[key]) ? "" : input[key]} onChange={event => change({ [key]: event.target.value === "" ? NaN : Number(event.target.value) })}/>{note && <small>{note}</small>}</label>;
  }
  async function apply() {
    if (!result || !productId || lock.current) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      await onApply(productId, { costPrice: Math.round(result.cost * 100) / 100, salePrice: result.price, pricing: input, filamentId });
      setMessage("Custo, preço e memória de cálculo salvos no produto.");
    } catch { setMessage("Não foi possível salvar. Tente novamente."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="content pricing-layout">
    <form className="panel pricing-form" onSubmit={event => { event.preventDefault(); void apply(); }}>
      <fieldset disabled={busy}>
        <h2>Calcular uma impressão</h2><p>Informe o consumo de todas as placas do lote. Os custos são divididos entre produtos finais iguais.</p>
        <div className="pricing-fields">
          <label className="full">Produto<select value={productId} onChange={event => selectProduct(event.target.value)}><option value="">Simulação sem salvar</option>{products.map(product => <option value={product.id} key={product.id}>{product.name}</option>)}</select><small>Selecionar outro produto carrega sua memória de cálculo ou inicia uma nova.</small></label>
          <label className="full">Filamento<select value={filamentId} onChange={event => { const filament = filaments.find(item => item.id === event.target.value); setFilamentId(event.target.value); change({ pricePerKg: filament?.pricePerKg ?? 0 }); }}><option value="">Informar custo manualmente</option>{filamentId && !filaments.some(item => item.id === filamentId) && <option value={filamentId}>Filamento indisponível</option>}{filaments.map(item => <option key={item.id} value={item.id}>{filamentLabel(item)}</option>)}</select></label>
          {field("pricePerKg", "Preço do filamento (R$/kg)")}
          {field("grams", "Peso total da impressão (g)", "Inclua suportes e purga.")}
          {field("hours", "Tempo de impressão (h)", "Ex.: 1,5 para uma hora e meia.")}
          {field("pieces", "Produtos finais iguais no lote")}
          <label>Lucro desejado<select value={input.profitMode} onChange={event => change({ profitMode: event.target.value as PricingInput["profitMode"] })}><option value="margin">Margem sobre o preço de venda (%)</option><option value="percent">Acréscimo sobre custo (%)</option><option value="fixed">Valor por peça (R$)</option></select></label>
          {field("profit", input.profitMode === "percent" ? "Acréscimo (%)" : input.profitMode === "margin" ? "Margem (%)" : "Lucro por peça (R$)")}
        </div>
        <section className="bambu-import"><h3>Componentes e montagem</h3><div className="pricing-fields">
          {field("componentsCost", "LED e outros componentes por produto (R$)", "Some lâmpada, fios, soquete e outros itens comprados. Não inclui embalagem.")}
          {field("laborMinutes", "Montagem e trabalho ativo do lote (min)", "Tempo total para montar todos os produtos do lote, sem contar a espera da impressão.")}
          {field("hourlyRate", "Valor da sua hora de trabalho (R$/h)")}
        </div></section>
        <button type="button" className="secondary" onClick={() => change({ printerPrice: 5200, watts: 110, tariff: 0.95, lifetimeHours: 5000, pricePerKg: 120, profitMode: "margin", profit: 30, packaging: 0 })}>Usar parâmetros da Pam · A1</button>
        <p>R$ 5.200 pela A1, R$ 120/kg, margem de 30% sobre o preço de venda e sem embalagem. Estimativas editáveis: 110 W, R$ 0,95/kWh e 5.000 h de vida útil. Não altera LED, montagem, falhas ou taxas.</p>
        <BambuImport key={productId} filaments={filaments} onApply={(data, id) => { change(data); if (id !== undefined) setFilamentId(id); setMessage("Dados da impressão aplicados. Confira os valores antes de salvar no produto."); }}/>
        <details><summary>Configurações avançadas</summary><p>Os valores começam zerados: preencha os custos do seu ateliê para obter uma estimativa completa.</p><div className="pricing-fields">
          {field("watts", "Potência média (W)")}{field("tariff", "Tarifa final (R$/kWh)", "Inclua a bandeira convertida para R$/kWh.")}
          {field("printerPrice", "Valor da impressora (R$)")}{field("lifetimeHours", "Vida útil da impressora (h)")}
          {field("failurePercent", "Tentativas perdidas (%)", "Reserva considera perda de uma impressão completa.")}
          {field("feePercent", "Taxas e impostos sobre a venda (%)", "Aplicados ao pagamento inteiro, incluindo frete.")}
          {field("fixedCost", "Custos fixos rateados por peça (R$)")}{field("packaging", "Embalagem por peça (R$)")}
          {field("shipping", "Frete por peça (R$)", "Em um pedido com várias peças, informe a parcela por unidade.")}
          <label>Tratamento do frete<select value={input.shippingMode} onChange={event => change({ shippingMode: event.target.value as PricingInput["shippingMode"] })}><option value="passThrough">Repassar sem lucro</option><option value="cost">Incluir no custo com lucro</option></select></label>
        </div></details>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="primary" disabled={!result || !productId || busy}>{busy ? "Salvando…" : "Aplicar custo e preço ao produto"}</button>
        {!productId && <p className="pricing-help">Selecione um produto cadastrado para salvar esta simulação.</p>}
        {message && <p role="status">{message}</p>}
      </fieldset>
    </form>
    <section className="panel pricing-result" aria-label="Resultado por peça" aria-live="polite"><h2>Resultado por peça</h2>{result ? <>
      <small>Preço sugerido {input.shipping > 0 ? "com frete" : ""}</small><strong className="pricing-price">{money(result.price)}</strong>
      <p>Arredondado para cima no centavo.</p>
      <dl>{([
        ["Filamento", result.filament], ["Energia", result.energy], ["Desgaste", result.wear], ["Reserva de falhas", result.failures], ["Montagem / mão de obra", result.labor], ["LED e componentes", input.componentsCost ?? 0], ["Custos fixos", input.fixedCost], ["Embalagem", input.packaging], ["Frete como custo", input.shippingMode === "cost" ? input.shipping : 0], ["Custo total", result.cost], ["Frete repassado", result.passThrough], ["Taxas e impostos", result.fees], ["Lucro estimado após taxas", result.netProfit],
      ] as [string, number][]).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}<div><dt>Margem após taxas</dt><dd>{result.margin.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</dd></div></dl>
      <p>A margem divide o lucro pelo preço final, incluindo frete. Valores estimados com os custos informados.</p>
    </> : <p>Corrija os campos para calcular.</p>}</section>
  </div>;
}
