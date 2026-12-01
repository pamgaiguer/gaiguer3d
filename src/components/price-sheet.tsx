"use client";

import { useState } from "react";

type Product = { id: string; name: string; salePrice: number; hideFromSheet?: boolean };
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PriceSheet({ products, onToggle }: { products: Product[]; onToggle: (id: string, hidden: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [subtitle, setSubtitle] = useState("Peças feitas em impressão 3D");
  const priced = products.filter(product => Number.isFinite(product.salePrice) && product.salePrice > 0).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const selected = priced.filter(product => !product.hideFromSheet);
  async function toggle(id: string, hide: boolean) {
    setBusy(id); setError("");
    try { await onToggle(id, hide); } catch { setError("Não foi possível salvar. Tente novamente."); }
    finally { setBusy(""); }
  }
  const missing = products.length - priced.length;
  return <div className="content price-sheet-workspace">
    <section className="panel price-sheet-controls">
      <h2>Preparar tabela para exposição</h2><p>Somente nomes e preços de venda aparecem na impressão. Custos, estoque e dados da conta ficam fora.</p>
      <label>Texto abaixo da marca<input value={subtitle} maxLength={120} onChange={event => setSubtitle(event.target.value)}/></label>
      {missing > 0 && <p role="status">{missing} produtos sem preço válido não serão incluídos. Preencha os preços em Produtos ou pela Calculadora.</p>}
      {error && <p className="login-error" role="alert">{error}</p>}
      {selected.map(product => <div className="price-sheet-choice" key={product.id}><button type="button" className="secondary" disabled={busy === product.id} onClick={() => void toggle(product.id, true)}>Tirar da tabela</button><label>Nome na tabela<input value={names[product.id] ?? product.name} maxLength={140} onChange={event => setNames(old => ({ ...old, [product.id]: event.target.value }))}/></label><strong>{money(product.salePrice)}</strong></div>)}
      <p>Itens tirados da tabela continuam cadastrados em Produtos e voltam se forem salvos de novo pela Calculadora. Os nomes editados aqui valem somente para esta impressão. Use papel A4, orientação retrato e desative cabeçalhos e rodapés do navegador.</p>
      <button className="primary" disabled={!selected.length} onClick={() => window.print()}>Imprimir / salvar como PDF</button>
    </section>
    <section className="price-sheet" aria-label="Prévia da tabela de preços">
      <header><span>GAIGUER 3D</span><h2>Tabela de preços</h2><p>{subtitle}</p></header>
      {selected.length ? <table><thead><tr><th scope="col">Produto</th><th scope="col">Preço</th></tr></thead><tbody>{selected.map(product => <tr key={product.id}><td>{names[product.id]?.trim() || product.name}</td><td>{money(product.salePrice)}</td></tr>)}</tbody></table> : <p className="price-sheet-empty">Cadastre preços e selecione os produtos para montar a tabela.</p>}
    </section>
  </div>;
}
