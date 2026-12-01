"use client";

import Image from "next/image";
import { useState } from "react";

type Product = { id: string; name: string; salePrice: number; hideFromSheet?: boolean };
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PriceSheet({ products, onToggle, onPrice }: { products: Product[]; onToggle: (id: string, hidden: boolean) => Promise<void>; onPrice: (id: string, price: number) => Promise<void> }) {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [subtitle, setSubtitle] = useState("Peças em Impressão 3D");
  const [pix, setPix] = useState("(11) 9-7262-5858");
  const priced = products.filter(product => Number.isFinite(product.salePrice) && product.salePrice > 0).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const label = (product: Product) => names[product.id]?.trim() || product.name.trim();
    const byName = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base", numeric: true });
  // Controls follow the registered name (rows don't jump while typing); the printed sheet follows the edited name.
  const selected = priced.filter(product => !product.hideFromSheet).sort((a, b) => byName(a.name.trim(), b.name.trim()));
  const printed = [...selected].sort((a, b) => byName(label(a), label(b)));
  async function toggle(id: string, hide: boolean) {
    setBusy(id); setError("");
    try { await onToggle(id, hide); } catch { setError("Não foi possível salvar. Tente novamente."); }
    finally { setBusy(""); }
  }
  async function savePrice(product: Product) {
    const draft = prices[product.id];
    if (draft === undefined) return;
    const value = Math.round(Number(draft.replace(",", ".")) * 100) / 100;
    if (!Number.isFinite(value) || value <= 0) { setError("Informe um preço maior que zero."); return; }
    if (value === product.salePrice) { setPrices(old => { const next = { ...old }; delete next[product.id]; return next; }); return; }
    setBusy(product.id); setError("");
    try {
      await onPrice(product.id, value);
      setPrices(old => { const next = { ...old }; delete next[product.id]; return next; });
      setSavedId(product.id);
    } catch { setError("Não foi possível salvar o preço. Tente novamente."); }
    finally { setBusy(""); }
  }
  const missing = products.length - priced.length;
  return <div className="content price-sheet-workspace">
    <section className="panel price-sheet-controls">
      <h2>Preparar tabela para exposição</h2><p>Somente nomes e preços de venda aparecem na impressão. Custos, estoque e dados da conta ficam fora.</p>
      <label>Texto à direita<input value={subtitle} maxLength={120} onChange={event => setSubtitle(event.target.value)}/></label>
      <label>Pix (telefone)<input value={pix} maxLength={60} onChange={event => setPix(event.target.value)}/></label>
      {missing > 0 && <p role="status">{missing} produtos sem preço válido não serão incluídos. Preencha os preços em Produtos ou pela Calculadora.</p>}
      {error && <p className="login-error" role="alert">{error}</p>}
      {selected.map(product => <div className="price-sheet-choice" key={product.id}><button type="button" className="secondary" disabled={busy === product.id} onClick={() => void toggle(product.id, true)}>Tirar da tabela</button><label>Nome na tabela<input value={names[product.id] ?? product.name} maxLength={140} onChange={event => setNames(old => ({ ...old, [product.id]: event.target.value }))}/></label><label className="price-sheet-price">Preço (R$)<input type="number" min="0.01" step="0.01" inputMode="decimal" disabled={busy === product.id} value={prices[product.id] ?? String(product.salePrice)} onChange={event => { setPrices(old => ({ ...old, [product.id]: event.target.value })); setSavedId(""); }} onBlur={() => void savePrice(product)} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}/>{savedId === product.id && <small className="quick-price-ok">✓ Salvo</small>}</label></div>)}
      <p>Itens tirados da tabela continuam cadastrados em Produtos e voltam se forem salvos de novo pela Calculadora. Preços editados aqui são salvos no produto ao sair do campo ou apertar Enter. Os nomes editados aqui valem somente para esta impressão. Use papel A4, orientação retrato e desative cabeçalhos e rodapés do navegador.</p>
      <button className="primary" disabled={!selected.length} onClick={() => window.print()}>Imprimir / salvar como PDF</button>
    </section>
    <section className="price-sheet" aria-label="Prévia da tabela de preços">
      <header><Image className="price-sheet-logo" src="/Gaiguer3D-fundotransparente.png" alt="Gaiguer 3D" width={284} height={222}/><h2>Tabela de preços</h2><p>{subtitle}</p></header>
      {pix.trim() && <div className="price-sheet-pix"><span>Pagamento via Pix</span><strong>{pix}</strong><small>chave: telefone</small></div>}
      {selected.length ? <table><thead><tr><th scope="col">Produto</th><th scope="col">Preço</th></tr></thead><tbody>{printed.map(product => <tr key={product.id}><td>{label(product)}</td><td>{money(Number(prices[product.id]?.replace(",", ".")) > 0 ? Number(prices[product.id].replace(",", ".")) : product.salePrice)}</td></tr>)}</tbody></table> : <p className="price-sheet-empty">Cadastre preços e selecione os produtos para montar a tabela.</p>}
    </section>
  </div>;
}
