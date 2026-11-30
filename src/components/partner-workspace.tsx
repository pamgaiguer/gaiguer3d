"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

type Access = { ownerUid: string; placeId: string };
type AccessState = { uid: string; admin?: boolean; access?: Access | null; error?: string };
type Place = { id: string; name: string };
type RequestItem = { id: string; placeId: string; kind: "order" | "consignment"; name: string; quantity: number; notes: string; status: string; createdBy: string };
type Shipment = { id: string; placeId?: string; status: string; totalQuantity?: number; quantity?: number; soldQuantity?: number; items?: { product: string; quantity: number; unitPrice: number }[]; product?: string };
const quantityOf = (item: Shipment) => item.totalQuantity ?? item.quantity ?? 0;

export function useWorkspaceAccess(user: User | null): AccessState {
  const [state, setState] = useState<AccessState>({ uid: "" });
  useEffect(() => {
    if (!db || !user) return;
    const uid = user.uid;
    let active = true;
    let admin: boolean | undefined;
    let access: Access | null | undefined;
    const errors: Record<string, string> = {};
    const publish = () => { if (active) setState({ uid, admin, access, error: Object.values(errors).join(" ") || undefined }); };
    const fail = (source: string) => (cause: { code: string }) => {
      errors[source] = cause.code === "permission-denied"
        ? `A leitura de ${source} foi negada pelo Firestore (permission-denied). Publique as regras de firestore.rules no mesmo projeto configurado no app. Para acesso administrativo, confira também admins/SEU_UID com active: true.`
        : `Não foi possível consultar ${source} (${cause.code}). Confira a conexão e a configuração do Firebase.`;
      publish();
    };
    const stopAdmin = onSnapshot(doc(db, "admins", uid), snap => { delete errors.admins; admin = snap.exists() && snap.data().active === true; publish(); }, fail("admins"));
    const stopAccess = user.email ? onSnapshot(doc(db, "partnerAccess", user.email.toLowerCase()), snap => { delete errors.partnerAccess; access = snap.exists() ? snap.data() as Access : null; publish(); }, fail("partnerAccess")) : () => {};
    if (!user.email) { access = null; publish(); }
    return () => { active = false; stopAdmin(); stopAccess(); };
  }, [user]);
  return state.uid === user?.uid ? state : { uid: user?.uid || "" };
}

export function PartnerAccessForm({ ownerUid, place }: { ownerUid: string; place: Place }) {
  const [email, setEmail] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "partnerAccess"), where("ownerUid", "==", ownerUid), where("placeId", "==", place.id)), snap => setMembers(snap.docs.map(item => item.id)), () => setError("Não foi possível carregar os editores."));
  }, [ownerUid, place.id]);
  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || busy) return;
    setBusy(true); setError("");
    try {
      await setDoc(doc(db, "partnerAccess", email.trim().toLowerCase()), { ownerUid, placeId: place.id });
      setEmail("");
    } catch { setError("Não foi possível vincular. O e-mail pode já pertencer a outro ateliê."); }
    finally { setBusy(false); }
  }
  async function revoke(member: string) {
    if (!db || busy) return;
    setBusy(true); setError("");
    try { await deleteDoc(doc(db, "partnerAccess", member)); }
    catch { setError("Não foi possível remover o acesso."); }
    finally { setBusy(false); }
  }
  return <div className="partner-access"><p>Vincule a conta Google da pessoa responsável por <b>{place.name}</b>. Ela verá apenas as consignações e os pedidos deste local.</p><form onSubmit={link}><div className="form-grid"><label className="full">E-mail do Editor<input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="pessoa@gmail.com"/></label></div><footer><button className="primary" disabled={busy}>Vincular Editor</button></footer></form>{members.map(member => <div className="partner-member" key={member}><span>{member}</span><button className="secondary" disabled={busy} onClick={() => revoke(member)}>Remover acesso</button></div>)}{error && <p className="login-error" role="alert">{error}</p>}</div>;
}

export function PartnerWorkspace({ user, access, admin = false, places = [], onSignOut }: { user: User | null; access?: Access; admin?: boolean; places?: Place[]; onSignOut?: () => void }) {
  const [selected, setSelected] = useState("");
  const placeId = admin ? (places.some(place => place.id === selected) ? selected : places[0]?.id || "") : access?.placeId || "";
  const ownerUid = admin ? user?.uid || "" : access?.ownerUid || "";
  if (!ownerUid) return <div className="content panel empty"><h3>Entre com sua conta para gerenciar os pedidos dos locais.</h3></div>;
  if (!placeId) return <div className="content panel empty"><h3>Cadastre um local primeiro.</h3></div>;
  return <div className={admin ? "content partner-workspace" : "partner-portal"}>
    {!admin && <header className="partner-heading"><div><small>GAIGUER 3D · EDITOR</small><h1>Meu local</h1><p>{user?.displayName || user?.email}</p></div><button className="secondary" onClick={onSignOut}>Sair</button></header>}
    {admin && <label className="partner-place">Local de consignação<select value={placeId} onChange={event => setSelected(event.target.value)}>{places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}</select></label>}
    <LocalWorkspace key={ownerUid + placeId} ownerUid={ownerUid} placeId={placeId} uid={user?.uid || ""} admin={admin}/>
  </div>;
}

function LocalWorkspace({ ownerUid, placeId, uid, admin }: { ownerUid: string; placeId: string; uid: string; admin: boolean }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [ready, setReady] = useState({ place: false, requests: false, shipments: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!db) return;
    const fail = () => { setError("Não foi possível carregar os dados deste local."); setPlace(null); setRequests([]); setShipments([]); };
    const stops = [
      onSnapshot(doc(db, "users", ownerUid, "places", placeId), snap => { setPlace(snap.exists() ? { id: snap.id, name: snap.data().name } : null); setReady(old => ({ ...old, place: true })); }, fail),
      onSnapshot(query(collection(db, "users", ownerUid, "requests"), where("placeId", "==", placeId)), snap => { setRequests(snap.docs.map(item => ({ ...item.data(), id: item.id }) as RequestItem)); setReady(old => ({ ...old, requests: true })); }, fail),
      onSnapshot(query(collection(db, "users", ownerUid, "consignments"), where("placeId", "==", placeId)), snap => { setShipments(snap.docs.map(item => ({ ...item.data(), id: item.id }) as Shipment)); setReady(old => ({ ...old, shipments: true })); }, fail),
    ];
    return () => stops.forEach(stop => stop());
  }, [ownerUid, placeId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const quantity = Number(data.get("quantity"));
    if (!name || !Number.isInteger(quantity) || quantity < 1) return;
    setBusy(true); setError("");
    try {
      await addDoc(collection(db, "users", ownerUid, "requests"), { placeId, kind: String(data.get("kind")), name, quantity, notes: String(data.get("notes") || "").trim(), status: "Pendente", createdBy: uid, createdAt: serverTimestamp() });
      form.reset();
    } catch { setError("Não foi possível enviar a solicitação."); }
    finally { setBusy(false); }
  }

  async function review(item: RequestItem, action: "approve" | "reject" | "send", price: number) {
    const database = db;
    if (!database || busy) return;
    setBusy(true); setError("");
    try {
      const ref = doc(database, "users", ownerUid, "requests", item.id);
      const shipmentRef = doc(collection(database, "users", ownerUid, "consignments"));
      await runTransaction(database, async transaction => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error("Solicitação não encontrada");
        const current = snapshot.data() as RequestItem;
        const sending = action === "send" || (action === "approve" && current.kind === "consignment");
        if (current.placeId !== placeId || (action === "send" ? current.status !== "Aprovado" : current.status !== "Pendente")) throw new Error("Solicitação já revisada");
        if (sending) {
          if (!Number.isFinite(price) || price < 0) throw new Error("Preço inválido");
          transaction.set(shipmentRef, { placeId, place: place?.name || "", items: [{ productId: "", product: current.name, quantity: current.quantity, unitPrice: price }], totalQuantity: current.quantity, totalValue: current.quantity * price, soldQuantity: 0, status: "Em exposição", date: new Date().toLocaleDateString("pt-BR"), requestId: item.id, createdAt: serverTimestamp() });
        }
        transaction.update(ref, { status: action === "reject" ? "Recusado" : sending ? "Enviado" : "Aprovado", updatedAt: serverTimestamp() });
      });
    } catch { setError("Não foi possível atualizar. A solicitação pode já ter sido revisada."); }
    finally { setBusy(false); }
  }

  async function reportSales(item: Shipment, soldQuantity: number) {
    if (!db || busy || !Number.isInteger(soldQuantity) || soldQuantity < 0 || soldQuantity > quantityOf(item)) return;
    setBusy(true); setError("");
    try { await updateDoc(doc(db, "users", ownerUid, "consignments", item.id), { soldQuantity, updatedAt: serverTimestamp() }); }
    catch { setError("Não foi possível informar as vendas."); }
    finally { setBusy(false); }
  }

  if (error && !place) return <p className="login-error" role="alert">{error}</p>;
  if (!Object.values(ready).every(Boolean)) return <p>Carregando o local…</p>;
  if (!place) return <p>Este local não está mais disponível. Fale com o ateliê.</p>;
  return <>
    <section className="panel partner-section"><h2>{place.name}</h2><p>{admin ? "Revise os pedidos e acompanhe as vendas informadas pelo parceiro." : "Solicite produtos, registre peças para consignação e informe suas vendas."}</p></section>
    {error && <p className="login-error" role="alert">{error}</p>}
    {!admin && <section className="panel partner-section"><h2>Nova solicitação</h2><p>Seu registro fica pendente da aprovação do ateliê.</p><form onSubmit={submit}><fieldset disabled={busy}><div className="form-grid"><label>O que deseja registrar?<select name="kind"><option value="order">Pedido de produto para este local</option><option value="consignment">Itens para consignação</option></select></label><label>Produto<input name="name" required maxLength={180} placeholder="Nome da peça ou produto desejado"/></label><label>Quantidade<input name="quantity" type="number" required min="1" step="1" defaultValue={1}/></label><label className="full">Detalhes do pedido<textarea name="notes" rows={3} maxLength={2000} placeholder="Cor desejada, personalização ou referência do modelo"/></label></div><footer><button className="primary" disabled={busy}>Enviar para aprovação</button></footer></fieldset></form></section>}
    <section className="panel partner-section"><h2>Pedidos e registros</h2>{!requests.length && <p>Nenhuma solicitação neste local.</p>}{requests.map(item => <article className="partner-record" key={item.id}><div><small>{item.kind === "order" ? "Pedido de produto" : "Registro de consignação"}</small><h3>{item.quantity}× {item.name}</h3><p className="partner-notes">{item.notes}</p><span className="status">{item.status}</span></div>{admin && ["Pendente", "Aprovado"].includes(item.status) && <ReviewControls item={item} busy={busy} onReview={review}/>}</article>)}</section>
    <section className="panel partner-section"><h2>Peças em consignação</h2>{!shipments.length && <p>Nenhuma consignação aprovada para este local.</p>}{shipments.map(item => <article className="partner-record" key={item.id}><div><h3>{item.items?.map(entry => `${entry.quantity}× ${entry.product}`).join(", ") || item.product}</h3><p>{item.soldQuantity || 0} vendidas · {Math.max(0, quantityOf(item) - (item.soldQuantity || 0))} restantes</p><span className="status">{quantityOf(item) > 0 && item.soldQuantity === quantityOf(item) ? "Tudo vendido" : item.status}</span></div><SalesControls key={item.id + ":" + (item.soldQuantity || 0)} item={item} busy={busy} onSave={reportSales}/></article>)}</section>
  </>;
}

function ReviewControls({ item, busy, onReview }: { item: RequestItem; busy: boolean; onReview: (item: RequestItem, action: "approve" | "reject" | "send", price: number) => Promise<void> }) {
  const [price, setPrice] = useState("");
  const needsPrice = item.kind === "consignment" || item.status === "Aprovado";
  return <form className="partner-controls" onSubmit={event => { event.preventDefault(); void onReview(item, item.status === "Aprovado" ? "send" : "approve", Number(price)); }}>{needsPrice && <label>Valor unitário de venda (R$)<input type="number" min="0" step="0.01" required value={price} onChange={event => setPrice(event.target.value)}/></label>}<button className="primary" disabled={busy}>{item.status === "Aprovado" ? "Registrar envio" : "Aprovar"}</button>{item.status === "Pendente" && <button className="secondary" type="button" disabled={busy} onClick={() => onReview(item, "reject", 0)}>Recusar</button>}</form>;
}
function SalesControls({ item, busy, onSave }: { item: Shipment; busy: boolean; onSave: (item: Shipment, sold: number) => Promise<void> }) {
  const [sold, setSold] = useState(String(item.soldQuantity || 0));
  return <form className="partner-controls" onSubmit={event => { event.preventDefault(); void onSave(item, Number(sold)); }}><label>Total de peças vendidas<input type="number" min="0" max={quantityOf(item)} step="1" required value={sold} onChange={event => setSold(event.target.value)}/></label><button className="secondary" type="button" disabled={busy} onClick={() => setSold(String(quantityOf(item)))}>Vendemos tudo</button><button className="primary" disabled={busy}>Salvar vendas</button></form>;
}
