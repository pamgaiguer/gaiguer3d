"use client";

import { useState, type FormEvent } from "react";

export type Filament = {
  id: string;
  color: string;
  material: string;
  brand: string;
  finish?: string; // Compatibility with registrations made before finish became part of the type.
  stockGrams?: number | null;
  minimumGrams?: number | null;
  pricePerKg?: number | null;
};
type FilamentData = Omit<Filament, "id">;

const brands = ["Bambu Lab", "Polymaker", "Polyflow", "eSun", "Sunlu", "Creality", "Anycubic", "Overture", "Prusament", "3DFila", "Voolt 3D", "GTMax3D", "National 3D", "Cliever"];
const materials = ["PLA", "PETG", "PLA Silk", "PLA Matte", "TPU"];
const colors = ["Azul", "Branco", "Fucsia", "Gold", "Laranja neon", "Multicolor", "Prata", "Preto", "Rosa", "Transparente", "Vermelho"];
const swatches: Record<string, string> = { Preto: "#25282d", Branco: "#ffffff", Vermelho: "#e34747", Gold: "#d4aa45", Prata: "#b8c0ca", "Laranja neon": "#ff7317", Azul: "#4081e4", Rosa: "#f3a0c0", Fucsia: "#dc32a1", Transparente: "repeating-linear-gradient(45deg,#dbe4e7 0 4px,#ffffff 4px 8px)", Multicolor: "linear-gradient(120deg,#ec6477,#ebc955,#67cbaa,#6999ed)" };
const filamentType = (item: Filament) => {
  if (item.material === "PLA" && ["silk", "matte"].includes(item.finish?.toLowerCase() || "")) {
    return item.finish?.toLowerCase() === "silk" ? "PLA Silk" : "PLA Matte";
  }
  return item.material;
};
export const filamentLabel = (item: Filament) => [item.color, filamentType(item), item.brand].filter(Boolean).join(" · ");
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const weight = (grams: number) => grams >= 1000 ? `${(grams / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg` : `${grams.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} g`;
const status = (item: Filament) => item.stockGrams == null ? "unknown" : item.stockGrams <= 0 ? "zero" : item.stockGrams <= (item.minimumGrams ?? 200) ? "low" : "ok";
const statusLabels = { unknown: "Não informado", zero: "Zerado", low: "Baixo", ok: "Em estoque" };
const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR"));

export function Filaments({ items, onEdit }: { items: Filament[]; onEdit: (item: Filament) => void }) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ brand: "", material: "", color: "" });
  const [low, setLow] = useState(false);
  const [zero, setZero] = useState(false);
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filtered = items.filter(item =>
    normalize([item.brand, filamentType(item), item.color].filter(Boolean).join(" ")).includes(normalize(search.trim())) &&
    Object.entries(filters).every(([key, value]) => !value || (key === "material" ? filamentType(item) : item[key as keyof typeof filters]) === value) &&
    ((!low && !zero) || (low && status(item) === "low") || (zero && status(item) === "zero"))
  );
  const totalWeight = items.reduce((sum, item) => sum + (item.stockGrams ?? 0), 0);
  const totalValue = items.reduce((sum, item) => sum + (item.stockGrams ?? 0) / 1000 * (item.pricePerKg ?? 0), 0);
  const missingValue = items.some(item => item.stockGrams == null || ((item.stockGrams ?? 0) > 0 && item.pricePerKg == null));
  const metrics = [
    { label: "Valor em estoque", value: money(totalValue), note: missingValue ? "Parcial · complete os saldos e preços" : "Calculado pelo custo por kg", icon: "＄", tone: "value" },
    { label: "Peso total", value: weight(totalWeight), note: `${items.filter(item => (item.stockGrams ?? 0) > 0).length} materiais com saldo`, icon: "◈", tone: "" },
    { label: "Estoque baixo", value: String(items.filter(item => status(item) === "low").length), note: "No limite mínimo ou abaixo", icon: "↓", tone: "low" },
    { label: "Sem estoque", value: String(items.filter(item => status(item) === "zero").length), note: "Materiais com saldo zerado", icon: "○", tone: "zero" },
  ];
  return <div className="content filament-workspace">
    <section className="filament-metrics">{metrics.map(metric => <article className={metric.tone} key={metric.label}><small><span>{metric.icon}</span> {metric.label}</small><strong>{metric.value}</strong><p>{metric.note}</p></article>)}</section>
    <section className="panel filament-filters" aria-label="Filtros de filamentos">
      <label className="filament-search">Buscar<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Fabricante, tipo ou cor…"/></label>
      {(["brand", "material", "color"] as const).map((key, index) => <label key={key}>{["Fabricante", "Tipo", "Cor"][index]}<select value={filters[key]} onChange={event => setFilters(old => ({ ...old, [key]: event.target.value }))}><option value="">Todos</option>{unique(items.map(item => (key === "material" ? filamentType(item) : item[key]) || "")).map(value => <option key={value}>{value}</option>)}</select></label>)}
      <fieldset><legend>Problemas de estoque</legend><label><input type="checkbox" checked={low} onChange={event => setLow(event.target.checked)}/> Baixo</label><label><input type="checkbox" checked={zero} onChange={event => setZero(event.target.checked)}/> Zerado</label></fieldset>
    </section>
    <div className="filament-results"><b>{filtered.length} {filtered.length === 1 ? "material" : "materiais"}</b>{(search || Object.values(filters).some(Boolean) || low || zero) && <button onClick={() => { setSearch(""); setFilters({ brand: "", material: "", color: "" }); setLow(false); setZero(false); }}>Limpar filtros</button>}</div>
    <div className="panel filament-table-wrap">
      <table className="filament-table"><thead><tr>{["Material", "Tipo", "Cor", "Saldo", "Saldo mínimo", "R$/kg", "Status", "Ações"].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{filtered.map(item => <tr key={item.id}>
          <td><b>{item.brand || "Sem fabricante"}</b></td>
          <td><b>{filamentType(item) || "—"}</b></td>
          <td><span className="filament-color"><i aria-hidden="true" style={{ background: swatches[item.color] || "#85949e" }}/>{item.color}</span></td>
          <td className="filament-number">{item.stockGrams == null ? "Não informado" : weight(item.stockGrams)}</td>
          <td className="filament-number">{weight(item.minimumGrams ?? 200)}</td>
          <td className="filament-number">{item.pricePerKg == null ? "—" : money(item.pricePerKg)}</td>
          <td><span className={`filament-stock ${status(item)}`}>{statusLabels[status(item)]}</span></td>
          <td><button className="secondary" aria-label={`Ajustar ${filamentLabel(item)}`} onClick={() => onEdit(item)}>Ajustar</button></td>
        </tr>)}</tbody>
      </table>
      {!filtered.length && <div className="empty"><span>◉</span><h3>{items.length ? "Nenhum filamento encontrado" : "Seus filamentos começam aqui"}</h3><p>{items.length ? "Altere os filtros para encontrar outros materiais." : "Clique em Novo filamento para cadastrar suas cores e seu estoque."}</p></div>}
    </div>
  </div>;
}

function Choice({ label, name, options, initial = "", required = false }: { label: string; name: string; options: string[]; initial?: string; required?: boolean }) {
  return <label>{label}<select name={name} defaultValue={initial} required={required}><option value="">Selecione</option>{Array.from(new Set(initial ? [...options, initial] : options)).sort((a, b) => name === "color" ? a.localeCompare(b, "pt-BR") : 0).map(value => <option key={value}>{value}</option>)}</select></label>;
}

export function FilamentForm({ filament, onSave, onCancel }: { filament?: Filament; onSave: (data: FilamentData, createAnother: boolean) => Promise<void>; onCancel: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const another = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "another";
    const text = (name: string) => String(data.get(name) || "").trim();
    const number = (name: string) => Number(data.get(name));
    const payload: FilamentData = { brand: text("brand"), material: text("material"), color: text("color"), finish: "" };
    // Empty optional fields are stored as unreported, rather than zero.
    for (const key of ["stockGrams", "minimumGrams", "pricePerKg"] as const) {
      payload[key] = text(key) ? number(key) : null;
    }
    if (!payload.brand || !payload.material || !payload.color || [payload.stockGrams, payload.minimumGrams, payload.pricePerKg].some(value => value != null && (!Number.isFinite(value) || value < 0))) {
      setError("Confira os campos obrigatórios e os valores informados."); return;
    }
    setSaving(true); setError("");
    try { await onSave(payload, another); if (another) { form.reset(); form.querySelector<HTMLSelectElement>("select")?.focus(); } }
    catch { setError("Não foi possível salvar o filamento. Tente novamente."); }
    finally { setSaving(false); }
  }
  return <form className="filament-form" onSubmit={submit}>
    <fieldset disabled={saving}><legend>Identidade</legend><div className="form-grid">
      <Choice label="Fabricante *" name="brand" options={brands} initial={filament?.brand} required/>
      <Choice label="Tipo *" name="material" options={materials} initial={filament ? filamentType(filament) : "PLA"} required/>
      <Choice label="Cor *" name="color" options={colors} initial={filament?.color} required/>
    </div></fieldset>
    <fieldset disabled={saving}><legend>Estoque</legend><div className="form-grid">
      <label>Saldo atual (g)<input name="stockGrams" type="number" min="0" step="0.01" defaultValue={filament?.stockGrams ?? ""} placeholder="Ex.: 1000"/><small className="field-help">Peso disponível de filamento, sem o carretel.</small></label>
      <label>Saldo mínimo (g)<input name="minimumGrams" type="number" min="0" step="0.01" required defaultValue={filament?.minimumGrams ?? 200}/><small className="field-help">O estoque fica baixo ao atingir esse limite.</small></label>
      <label>Custo por kg (R$)<input name="pricePerKg" type="number" min="0" step="0.01" defaultValue={filament?.pricePerKg ?? ""} placeholder="Ex.: 110,00"/></label>
    </div></fieldset>
    {error && <p className="login-error" role="alert">{error}</p>}
    <footer><button className="primary" type="submit" disabled={saving}>{saving ? "Salvando…" : "Salvar filamento"}</button>{!filament && <button className="secondary" type="submit" value="another" disabled={saving}>Salvar e criar outro</button>}<button className="secondary" type="button" onClick={onCancel} disabled={saving}>Cancelar</button></footer>
  </form>;
}
