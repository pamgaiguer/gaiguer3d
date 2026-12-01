"use client";

import { useState } from "react";
import { readBambuFileDetails, type SlicedPlate } from "@/lib/bambu-import";
import { findProduct, kitPrice, nameFromFile, quickDefaults, quickFee, quickLabor, quickPrice } from "@/lib/quick-price";
import type { PricingInput } from "@/lib/pricing";
import type { Filament } from "./filaments";

type Product = { id: string; name: string; thumbnailUrl?: string };
export type QuickSave = { costPrice: number; salePrice: number; pricing: PricingInput; thumbnailUrl?: string };
type Kit = { key: string; name: string; parts: string[]; single: boolean; saved?: boolean };
type Row = { key: string; file: string; name: string; plates?: SlicedPlate[]; thumbnail?: string; error?: string; pieces: string; components: string; led?: boolean; saved?: boolean };
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function QuickPrice({ products, filaments, onUpdate, onCreate }: {
  products: Product[]; filaments: Filament[];
  onUpdate: (id: string, data: QuickSave) => Promise<void>;
  onCreate: (name: string, data: QuickSave) => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [roundUp, setRoundUp] = useState(true);
  const [labor, setLabor] = useState(String(quickLabor));
  const [fee, setFee] = useState(String(quickFee));
  const [margin, setMargin] = useState(String(quickDefaults.profit));
  const [led, setLed] = useState("5");
  const [kitSingle, setKitSingle] = useState(true);
  const [kits, setKits] = useState<Kit[]>([]);
  const [kitName, setKitName] = useState("Kit Natal");
  const [kitParts, setKitParts] = useState<string[]>([]);
  const feePercent = Math.min(99, Math.max(0, Number(fee.replace(",", ".")) || 0));
  const ledCost = Math.max(0, Number(led.replace(",", ".")) || 0);
  const marginPercent = Math.min(99, Math.max(0, Number(margin.replace(",", ".")) || 0));
  const unsave = () => { setRows(old => old.map(row => ({ ...row, saved: false }))); setKits(old => old.map(kit => ({ ...kit, saved: false }))); };
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const patch = (key: string, data: Partial<Row>) => setRows(old => old.map(row => row.key === key ? { ...row, ...data, saved: false } : row));
  function compute(row: Row) {
    if (!row.plates) return undefined;
    try { return quickPrice(row.plates, filaments, { pieces: Math.max(1, Math.floor(Number(row.pieces) || 1)), componentsCost: Math.max(0, Number(row.components.replace(",", ".")) || 0) + (row.led ? ledCost : 0), laborPerPiece: Math.max(0, Number(labor.replace(",", ".")) || 0), feePercent, marginPercent, roundUp }); }
    catch (cause) { return cause instanceof Error ? cause.message : "Não foi possível calcular."; }
  }
  function computeKit(kit: Kit) {
    const parts = kit.parts.map(key => rows.find(row => row.key === key)).map(row => row && compute(row));
    if (parts.some(part => !part || typeof part === "string")) return "Um item do kit foi removido ou tem erro.";
    const done = parts as Exclude<(typeof parts)[number], string | undefined>[];
    // One product split across files: charge labor once instead of once per file.
    const costs = kit.single ? [...done.map(part => part.costPrice - part.result.labor), Math.max(...done.map(part => part.result.labor))] : done.map(part => part.costPrice);
    try { return kitPrice(costs, { feePercent, marginPercent, roundUp }); }
    catch (cause) { return cause instanceof Error ? cause.message : "Não foi possível calcular."; }
  }
  const kitThumb = (kit: Kit) => kit.parts.map(key => rows.find(row => row.key === key)?.thumbnail).find(Boolean);
  async function load(files: FileList | null) {
    if (!files?.length) return;
    setMessage("");
    const loaded = await Promise.all(Array.from(files).map(async (file, i): Promise<Row> => {
      const base = { key: `${Date.now()}-${i}-${file.name}`, file: file.name, name: nameFromFile(file.name), pieces: "", components: "" };
      try { return { ...base, ...await readBambuFileDetails(file) }; }
      catch (cause) { return { ...base, error: cause instanceof Error ? cause.message : "Não foi possível ler este arquivo." }; }
    }));
    setRows(old => [...old, ...loaded]);
  }
  async function saveAll() {
    setBusy(true); setMessage("");
    let ok = 0; const failed: string[] = [];
    for (const row of rows) {
      const calc = compute(row);
      if (row.saved || !calc || typeof calc === "string" || !row.name.trim()) continue;
      const existing = findProduct(products, row.name);
      // Keep a MakerWorld photo; replace only a missing image or one that came from a previous file.
      const keepImage = existing?.thumbnailUrl && !existing.thumbnailUrl.startsWith("data:");
      const data = { costPrice: calc.costPrice, salePrice: calc.salePrice, pricing: calc.input, ...(row.thumbnail && !keepImage ? { thumbnailUrl: row.thumbnail } : {}) };
      try {
        if (existing) await onUpdate(existing.id, data); else await onCreate(row.name.trim(), data);
        ok++; setRows(old => old.map(item => item.key === row.key ? { ...item, saved: true } : item));
      } catch { failed.push(row.name); }
    }
    for (const kit of kits) {
      const calc = computeKit(kit);
      if (kit.saved || typeof calc === "string" || !kit.name.trim()) continue;
      const existing = findProduct(products, kit.name);
      const thumbnail = kitThumb(kit);
      const keepImage = existing?.thumbnailUrl && !existing.thumbnailUrl.startsWith("data:");
      const data = { costPrice: calc.costPrice, salePrice: calc.salePrice, pricing: calc.input, ...(thumbnail && !keepImage ? { thumbnailUrl: thumbnail } : {}) };
      try {
        if (existing) await onUpdate(existing.id, data); else await onCreate(kit.name.trim(), data);
        ok++; setKits(old => old.map(item => item.key === kit.key ? { ...item, saved: true } : item));
      } catch { failed.push(kit.name); }
    }
    setBusy(false);
    setMessage(failed.length ? `${ok} salvo(s). Falhou: ${failed.join(", ")}. Tente novamente.` : `${ok} produto(s) salvo(s). Já aparecem em Tabela de preços.`);
  }
  const pending = rows.filter(row => { const calc = compute(row); return !row.saved && calc && typeof calc !== "string" && row.name.trim(); }).length
    + kits.filter(kit => !kit.saved && typeof computeKit(kit) !== "string" && kit.name.trim()).length;
  const valid = rows.filter(row => { const calc = compute(row); return calc && typeof calc !== "string"; });
  return <div className="content"><section className="panel quick-price" aria-label="Cálculo rápido">
    <h2>Cálculo rápido</h2>
    <p>Suba um ou vários arquivos fatiados (.gcode.3mf). Todas as placas de um arquivo contam como um produto. Usa os parâmetros da A1 (R$ 120/kg ou o R$/kg dos filamentos cadastrados do mesmo tipo, 110 W, R$ 0,95/kWh, 5.000 h de vida útil). Preço = custo ÷ (1 − (taxa do local + margem)), a mão de obra por peça (cola, montagem, retirada de suporte) e a taxa do local, somada ao preço.</p>
    <div className="quick-price-top">
      <label className="primary quick-price-file">⇧ Escolher arquivos<input type="file" multiple accept=".3mf,.gcode" disabled={busy} onChange={event => { void load(event.target.files); event.target.value = ""; }}/></label>
      <label className="quick-price-labor">Mão de obra por peça (R$)<input type="number" min="0" step="any" value={labor} onChange={event => { setLabor(event.target.value); unsave(); }}/></label>
      <label className="quick-price-labor">Preço da lâmpada LED (R$)<input type="number" min="0" step="any" placeholder="Ex.: 5,00" value={led} onChange={event => { setLed(event.target.value); unsave(); }}/></label>
      <label className="quick-price-labor">Margem de lucro (%)<input type="number" min="0" max="84" step="any" value={margin} onChange={event => { setMargin(event.target.value); unsave(); }}/></label>
      <label className="quick-price-labor">Taxa do local (%)<input type="number" min="0" max="99" step="any" value={fee} onChange={event => { setFee(event.target.value); unsave(); }}/></label>
      <label className="quick-price-round"><input type="checkbox" checked={roundUp} onChange={event => { setRoundUp(event.target.checked); unsave(); }}/> Arredondar para a dezena (final 1–4 desce, 5–9 sobe)</label>
    </div>
    {rows.length > 0 && <div className="quick-price-list">{rows.map(row => {
      const calc = compute(row); const existing = findProduct(products, row.name);
      return <div className="quick-price-row" key={row.key}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local data URL from the file */}
        {row.thumbnail ? <img className="quick-price-thumb" src={row.thumbnail} alt="" width={64} height={64}/> : <span className="quick-price-thumb" aria-hidden="true"/>}
        <label>Nome na tabela<input value={row.name} maxLength={140} onChange={event => patch(row.key, { name: event.target.value })}/><small>{row.file}{row.plates ? ` · ${row.plates.length} placa(s), ${row.plates.reduce((sum, plate) => sum + (plate.objects ?? 0), 0)} objeto(s)` : ""} · {existing ? "atualiza produto existente" : "cria produto novo"}</small></label>
        {row.error ? <p className="login-error" role="alert">{row.error}</p> : <>
          <label>Qtd. por impressão<input type="number" min="1" step="1" placeholder="1" value={row.pieces} onChange={event => patch(row.key, { pieces: event.target.value })}/></label>
          <div className="quick-price-extras"><label className="quick-price-led"><input type="checkbox" checked={!!row.led} onChange={event => patch(row.key, { led: event.target.checked })}/> Inclui lâmpada de LED?</label>{row.led && !ledCost && <small className="login-error">Informe o preço da lâmpada no topo.</small>}<label>Outras peças (R$)<input type="number" min="0" step="any" placeholder="0" value={row.components} onChange={event => patch(row.key, { components: event.target.value })}/></label></div>
          <div className="quick-price-value">{typeof calc === "string" ? <p className="login-error">{calc}</p> : calc && <>
            <strong>{money(calc.salePrice)}</strong>
            <small>{calc.input.grams.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} g · {Math.floor(calc.input.hours)}h{String(Math.round(calc.input.hours * 60) % 60).padStart(2, "0")} · custo {money(calc.costPrice)}</small>
            {row.saved && <small className="quick-price-ok">✓ Salvo</small>}
          </>}</div>
        </>}
        <button type="button" className="secondary" aria-label={`Remover ${row.name}`} onClick={() => setRows(old => old.filter(item => item.key !== row.key))}>×</button>
      </div>;
    })}</div>}
    {valid.length > 1 && <section className="bambu-import quick-kit" aria-label="Montar kit">
      <h3>Montar kit</h3><p>Soma o custo de uma unidade de cada item marcado; margem e taxa entram uma vez sobre o total.</p>
      <label>Nome do kit<input value={kitName} maxLength={140} onChange={event => setKitName(event.target.value)}/></label>
      <div className="quick-kit-parts">{valid.map(row => <label key={row.key}><input type="checkbox" checked={kitParts.includes(row.key)} onChange={event => setKitParts(old => event.target.checked ? [...old, row.key] : old.filter(key => key !== row.key))}/> {row.name}</label>)}</div>
      <label className="quick-price-led"><input type="checkbox" checked={kitSingle} onChange={event => setKitSingle(event.target.checked)}/> É um produto só (mão de obra cobrada uma vez)</label>
      <button type="button" className="secondary" disabled={kitParts.length < 2 || !kitName.trim()} onClick={() => { setKits(old => [...old, { key: `kit-${Date.now()}`, name: kitName.trim(), parts: kitParts, single: kitSingle }]); setKitParts([]); }}>Adicionar kit à lista</button>
    </section>}
    {kits.length > 0 && <div className="quick-price-list">{kits.map(kit => {
      const calc = computeKit(kit); const existing = findProduct(products, kit.name);
      return <div className="quick-price-row quick-kit-row" key={kit.key}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local data URL from the file */}
        {kitThumb(kit) ? <img className="quick-price-thumb" src={kitThumb(kit)} alt="" width={64} height={64}/> : <span className="quick-price-thumb" aria-hidden="true"/>}
        <label>Nome na tabela<input value={kit.name} maxLength={140} onChange={event => setKits(old => old.map(item => item.key === kit.key ? { ...item, name: event.target.value, saved: false } : item))}/><small>{kit.single ? "Produto em partes" : "Kit"}: {kit.parts.map(key => rows.find(row => row.key === key)?.name ?? "item removido").join(" + ")} · {existing ? "atualiza produto existente" : "cria produto novo"}</small></label>
        <div className="quick-price-value">{typeof calc === "string" ? <p className="login-error">{calc}</p> : <><strong>{money(calc.salePrice)}</strong><small>custo {money(calc.costPrice)} · taxa {money(calc.result.fees)}</small>{kit.saved && <small className="quick-price-ok">✓ Salvo</small>}</>}</div>
        <button type="button" className="secondary" aria-label={`Remover ${kit.name}`} onClick={() => setKits(old => old.filter(item => item.key !== kit.key))}>×</button>
      </div>;
    })}</div>}
    {rows.length > 0 && <div className="bambu-actions"><button type="button" className="secondary" disabled={busy} onClick={() => { setRows([]); setKits([]); setKitParts([]); setMessage(""); }}>Limpar</button><button type="button" className="primary" disabled={busy || !pending} onClick={() => void saveAll()}>{busy ? "Salvando…" : `Salvar ${pending} na tabela de preços`}</button></div>}
    {message && <p role="status">{message}</p>}
  </section></div>;
}
