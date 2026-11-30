"use client";

import { useRef, useState } from "react";
import { combinePlates, readBambuFile, type SlicedPlate } from "@/lib/bambu-import";
import { filamentLabel, type Filament } from "./filaments";

export function BambuImport({ filaments, onApply }: { filaments: Filament[]; onApply: (data: { grams: number; hours: number; pieces: number; pricePerKg?: number }, filamentId?: string) => void }) {
  const [plates, setPlates] = useState<SlicedPlate[]>([]);
  const [index, setIndex] = useState(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [pieces, setPieces] = useState("");
  const [grams, setGrams] = useState("");
  const [hours, setHours] = useState("");
  const [costs, setCosts] = useState<{ id: string; price: string }[]>([]);
  const generation = useRef(0);
  function prepare(plate: SlicedPlate) {
    setGrams(plate.grams === undefined ? "" : String(plate.grams));
    setHours(plate.hours === undefined ? "" : String(plate.hours));
    setPieces(""); setCosts(plate.materials.map(() => ({ id: "", price: "" })));
  }
  const plate = index === -1 ? combinePlates(plates) : plates[index];
  const materialTotal = plate?.materials.reduce((sum, material) => sum + (material.grams ?? 0), 0) ?? 0;
  const canPriceMaterials = !!plate?.materials.length && plate.materials.every(material => material.grams !== undefined) && plate.grams !== undefined && Math.abs(materialTotal - plate.grams) <= Math.max(.1, plate.grams * .001);
  const priceReady = !canPriceMaterials || costs.every(cost => cost.price.trim() !== "" && Number.isFinite(Number(cost.price)) && Number(cost.price) >= 0);
  const ready = Number(grams) > 0 && Number.isFinite(Number(grams)) && Number(hours) > 0 && Number.isFinite(Number(hours)) && (pieces.trim() === "" || (Number.isInteger(Number(pieces)) && Number(pieces) > 0)) && priceReady;
  return <section className="bambu-import" aria-label="Importar impressão">
    <h3>Importar do Bambu Studio</h3><p>Leitura local, sem upload. O arquivo é descartado após a consulta; somente os valores aplicados podem ser salvos no produto.</p>
    <label>Arquivo fatiado<input type="file" accept=".3mf,.gcode" disabled={reading} onChange={async event => {
      const file = event.target.files?.[0]; event.target.value = "";
      if (!file) return;
      const request = ++generation.current;
      setReading(true); setError(""); setPlates([]);
      try { const found = await readBambuFile(file); if (request === generation.current) { setPlates(found); setIndex(0); prepare(found[0]); } }
      catch (cause) { if (request === generation.current) setError(cause instanceof Error ? cause.message : "Não foi possível ler este arquivo."); }
      finally { if (request === generation.current) setReading(false); }
    }}/></label>
    {reading && <p role="status">Consultando os dados da impressão…</p>}
    {error && <p className="login-error" role="alert">{error}</p>}
    {plate && <>
      <div className="pricing-fields"><label className="full">Placa<select value={index} onChange={event => { const next = Number(event.target.value); setIndex(next); prepare(next === -1 ? combinePlates(plates) : plates[next]); }}>{plates.length > 1 && <option value={-1}>Somar todas as placas (um lote)</option>}{plates.map((item, i) => <option key={i} value={i}>Placa {item.id}</option>)}</select></label>
        <label>Peso total (g)<input type="number" min="0" step="any" value={grams} onChange={event => setGrams(event.target.value)}/>{plate.grams === undefined && <small>Peso ausente: preencha manualmente.</small>}</label>
        <label>Tempo total (h)<input type="number" min="0" step="any" value={hours} onChange={event => setHours(event.target.value)}/>{plate.hours === undefined ? <small>Tempo ausente: preencha manualmente.</small> : <small>{Math.floor(plate.hours)} h {Math.floor(plate.hours * 60) % 60} min {Math.round(plate.hours * 3600) % 60} s</small>}</label>
        <label className="full">Quantos produtos finais iguais esta seleção produz? (opcional)<input type="number" min="1" step="1" value={pieces} placeholder="1" onChange={event => setPieces(event.target.value)}/><small>{plate.objects ? `${plate.objects} objetos encontrados. ` : ""}Vazio conta como 1 produto. Partes de um mesmo produto não devem ser contadas separadamente. Para produtos diferentes, faça o rateio manual.</small></label>
      </div>
      {plate.materials.map((material, i) => <div className="bambu-material" key={i}><b>Material {material.id}: {material.type || "Não informado"} · {material.color || "Cor não informada"} · {material.grams === undefined ? "Peso não informado" : `${material.grams.toLocaleString("pt-BR")} g`}</b>{canPriceMaterials && <div className="pricing-fields"><label>Filamento cadastrado<select value={costs[i]?.id || ""} onChange={event => { const id = event.target.value; const filament = filaments.find(item => item.id === id); setCosts(old => old.map((cost, j) => j === i ? { id, price: filament?.pricePerKg == null ? "" : String(filament.pricePerKg) } : cost)); }}><option value="">Informar preço manualmente</option>{filaments.map(item => <option key={item.id} value={item.id}>{filamentLabel(item)}</option>)}</select></label><label>Preço (R$/kg)<input type="number" min="0" step="any" value={costs[i]?.price || ""} onChange={event => setCosts(old => old.map((cost, j) => j === i ? { ...cost, price: event.target.value } : cost))}/></label></div>}</div>)}
      {!canPriceMaterials && <p>Não há um rateio completo por material. O preço por kg atual da calculadora será mantido; confira-o após importar.</p>}
      {canPriceMaterials && plate.materials.length > 1 && <p>O preço por kg será a média ponderada pelo consumo de cada material. A calculadora guardará essa média.</p>}
      <div className="bambu-actions"><button className="secondary" type="button" onClick={() => { setPlates([]); setError(""); }}>Descartar consulta</button><button className="primary" type="button" disabled={!ready} onClick={() => {
        const pricePerKg = canPriceMaterials ? costs.reduce((sum, cost, i) => sum + Number(cost.price) * plate.materials[i].grams!, 0) / materialTotal : undefined;
        onApply({ grams: Number(grams), hours: Number(hours), pieces: pieces.trim() === "" ? 1 : Number(pieces), ...(pricePerKg === undefined ? {} : { pricePerKg }) }, canPriceMaterials ? (costs.length === 1 ? costs[0].id : "") : undefined);
        setPlates([]); setError("");
      }}>Usar na calculadora</button></div>
    </>}
  </section>;
}
