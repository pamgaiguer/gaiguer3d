"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";

type Tab = "inicio" | "produtos" | "consignacoes" | "orcamentos" | "locais";
type Product = { id: string; name: string; category: string; quantity: number; salePrice: number; link?: string };
type Place = { id: string; name: string; contact: string; city: string };
type Consignment = { id: string; product: string; place: string; quantity: number; status: string; date: string };
type Quote = { id: string; customer: string; description: string; total: number; status: string; date: string };

const demoProducts: Product[] = [
  { id: "p1", name: "Books Read This Year", category: "Contador de leitura", quantity: 3, salePrice: 48 },
  { id: "p2", name: "Voronoi Incense Holder XL", category: "Porta-incenso", quantity: 3, salePrice: 35 },
  { id: "p3", name: "Stretching Cat Incense Holder", category: "Porta-incenso", quantity: 1, salePrice: 32 },
  { id: "p4", name: "Magic Pen Tray", category: "Organizador", quantity: 1, salePrice: 28 },
];
const demoPlaces: Place[] = [
  { id: "l1", name: "Livraria do Centro", contact: "Marina", city: "São Paulo" },
  { id: "l2", name: "Café & Arte", contact: "Rafael", city: "Campinas" },
];
const demoConsignments: Consignment[] = [
  { id: "c1", product: "Books Read This Year", place: "Livraria do Centro", quantity: 3, status: "Em exposição", date: "27/08/2026" },
  { id: "c2", product: "Voronoi Incense Holder XL", place: "Café & Arte", quantity: 2, status: "Em exposição", date: "25/08/2026" },
];
const demoQuotes: Quote[] = [
  { id: "o1", customer: "Ana Paula", description: "Kit marcadores personalizados", total: 120, status: "Aguardando", date: "28/08/2026" },
  { id: "o2", customer: "João", description: "3 vasos decorativos", total: 165, status: "Aprovado", date: "26/08/2026" },
];
const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: "inicio", label: "Visão geral", icon: "⌂" }, { id: "produtos", label: "Produtos", icon: "◇" },
  { id: "consignacoes", label: "Consignações", icon: "↔" }, { id: "orcamentos", label: "Orçamentos", icon: "▤" },
  { id: "locais", label: "Locais", icon: "⌖" },
];
const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

function Logo() { return <div className="logo"><span>G</span><div><strong>Gaiguer</strong><small>atelier 3D</small></div></div>; }
function Status({ children }: { children: ReactNode }) { const key = String(children).toLowerCase(); return <span className={`status ${key.includes("aprov") ? "green" : key.includes("aguard") ? "amber" : "blue"}`}>{children}</span>; }
function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <div className="modal-backdrop" onMouseDown={onClose}><section className="modal" onMouseDown={(e) => e.stopPropagation()}><header><div><small>NOVO REGISTRO</small><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar">×</button></header>{children}</section></div>; }

export default function Home() {
  const [tab, setTab] = useState<Tab>("inicio"); const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured); const [mobileMenu, setMobileMenu] = useState(false);
  const [modal, setModal] = useState<"product" | "place" | "consignment" | "quote" | null>(null);
  const [products, setProducts] = useState<Product[]>(demoProducts); const [places, setPlaces] = useState<Place[]>(demoPlaces);
  const [consignments, setConsignments] = useState<Consignment[]>(demoConsignments); const [quotes, setQuotes] = useState<Quote[]>(demoQuotes);

  useEffect(() => { if (!auth) return; return onAuthStateChanged(auth, (next) => { setUser(next); setAuthReady(true); }); }, []);
  useEffect(() => { if (!db || !user) return; const unsubs = [listen<Product>(user.uid,"products",setProducts),listen<Place>(user.uid,"places",setPlaces),listen<Consignment>(user.uid,"consignments",setConsignments),listen<Quote>(user.uid,"quotes",setQuotes)]; return () => unsubs.forEach((u) => u()); }, [user]);

  const inventoryTotal = useMemo(() => products.reduce((sum,x)=>sum+Number(x.quantity||0),0),[products]);
  const consignedTotal = useMemo(() => consignments.reduce((sum,x)=>sum+Number(x.quantity||0),0),[consignments]);
  const quoteTotal = useMemo(() => quotes.filter(x=>x.status!=="Recusado").reduce((sum,x)=>sum+Number(x.total||0),0),[quotes]);
  async function enter(){ if(auth) await signInWithPopup(auth,new GoogleAuthProvider()); }
  if(!authReady) return <main className="loading">Preparando seu ateliê…</main>;
  if(isFirebaseConfigured&&!user) return <Login onLogin={enter}/>;

  async function add(kind:"products"|"places"|"consignments"|"quotes",data:Record<string,string|number>){
    if(db&&user) await addDoc(collection(db,"users",user.uid,kind),{...data,createdAt:serverTimestamp()});
    else { const item={id:crypto.randomUUID(),...data}; if(kind==="products")setProducts(o=>[item as Product,...o]);if(kind==="places")setPlaces(o=>[item as Place,...o]);if(kind==="consignments")setConsignments(o=>[item as Consignment,...o]);if(kind==="quotes")setQuotes(o=>[item as Quote,...o]); }
    setModal(null);
  }
  async function remove(kind:"products"|"places"|"consignments"|"quotes",id:string){ if(!confirm("Remover este registro?"))return;if(db&&user)await deleteDoc(doc(db,"users",user.uid,kind,id));else{if(kind==="products")setProducts(o=>o.filter(x=>x.id!==id));if(kind==="places")setPlaces(o=>o.filter(x=>x.id!==id));if(kind==="consignments")setConsignments(o=>o.filter(x=>x.id!==id));if(kind==="quotes")setQuotes(o=>o.filter(x=>x.id!==id));}}
  const titles:Record<Tab,[string,string]>={inicio:["Olá, Pam!","Aqui está um resumo do seu ateliê hoje."],produtos:["Produtos","Seu catálogo de modelos e peças 3D."],consignacoes:["Consignações","Acompanhe cada peça fora do ateliê."],orcamentos:["Orçamentos","Organize pedidos e oportunidades de venda."],locais:["Locais parceiros","Lojas e espaços que recebem suas peças."]};

  return <div className="app-shell"><aside className={mobileMenu?"sidebar open":"sidebar"}><Logo/><nav>{tabs.map(item=><button key={item.id} className={tab===item.id?"active":""} onClick={()=>{setTab(item.id);setMobileMenu(false)}}><span>{item.icon}</span>{item.label}</button>)}</nav><div className="sidebar-bottom">{!isFirebaseConfigured&&<div className="demo-note"><b>Modo demonstração</b><span>Configure o Firebase para salvar na nuvem.</span></div>}<div className="profile"><div className="avatar">{user?.displayName?.[0]||"P"}</div><div><b>{user?.displayName||"Pam"}</b><small>{user?.email||"Ateliê local"}</small></div>{user&&<button onClick={()=>auth&&signOut(auth)} title="Sair">↗</button>}</div></div></aside>
    <main className="main"><header className="topbar"><button className="menu" onClick={()=>setMobileMenu(!mobileMenu)}>☰</button><div><h1>{titles[tab][0]}</h1><p>{titles[tab][1]}</p></div><button className="primary" onClick={()=>setModal(tab==="locais"?"place":tab==="consignacoes"?"consignment":tab==="orcamentos"?"quote":"product")}>＋ <span>Novo {tab==="locais"?"local":tab==="consignacoes"?"envio":tab==="orcamentos"?"orçamento":"produto"}</span></button></header>
      {tab==="inicio"&&<Dashboard products={products} places={places} consignments={consignments} quotes={quotes} inventoryTotal={inventoryTotal} consignedTotal={consignedTotal} quoteTotal={quoteTotal} setTab={setTab}/>} {tab==="produtos"&&<Products items={products} onRemove={id=>remove("products",id)}/>} {tab==="locais"&&<Places items={places} consignments={consignments} onRemove={id=>remove("places",id)}/>} {tab==="consignacoes"&&<Consignments items={consignments} onRemove={id=>remove("consignments",id)}/>} {tab==="orcamentos"&&<Quotes items={quotes} onRemove={id=>remove("quotes",id)}/>}</main>
    {mobileMenu&&<div className="menu-shade" onClick={()=>setMobileMenu(false)}/>} {modal==="product"&&<Modal title="Cadastrar produto" onClose={()=>setModal(null)}><ProductForm onSave={d=>add("products",d)}/></Modal>} {modal==="place"&&<Modal title="Cadastrar local" onClose={()=>setModal(null)}><PlaceForm onSave={d=>add("places",d)}/></Modal>} {modal==="consignment"&&<Modal title="Registrar consignação" onClose={()=>setModal(null)}><ConsignmentForm products={products} places={places} onSave={d=>add("consignments",d)}/></Modal>} {modal==="quote"&&<Modal title="Criar orçamento" onClose={()=>setModal(null)}><QuoteForm onSave={d=>add("quotes",d)}/></Modal>}</div>;
}

function listen<T>(uid:string,name:string,setter:(items:T[])=>void){if(!db)return()=>undefined;return onSnapshot(query(collection(db,"users",uid,name),orderBy("createdAt","desc")),snap=>setter(snap.docs.map(x=>({id:x.id,...x.data()})as T)));}
function Login({onLogin}:{onLogin:()=>Promise<void>}){return <main className="login"><section><Logo/><div className="login-art"><span>⌁</span><i>✦</i></div><h1>Seu ateliê, organizado.</h1><p>Produtos, orçamentos e consignações em um só lugar — simples como deve ser.</p><button className="google" onClick={onLogin}><b>G</b> Continuar com Google</button><small>Seus dados ficam protegidos na sua conta.</small></section></main>}
function PanelTitle({title,action,onClick}:{title:string;action:string;onClick:()=>void}){return <header className="panel-title"><h2>{title}</h2><button onClick={onClick}>{action} →</button></header>}
function Dashboard(p:{products:Product[];places:Place[];consignments:Consignment[];quotes:Quote[];inventoryTotal:number;consignedTotal:number;quoteTotal:number;setTab:(t:Tab)=>void}){const cards=[["Peças cadastradas",p.inventoryTotal,"◇","peach"],["Em consignação",p.consignedTotal,"↔","blue"],["Locais parceiros",p.places.length,"⌖","sage"],["Em orçamentos",money(p.quoteTotal),"▤","gold"]];return <div className="content"><section className="stats">{cards.map(([label,value,icon,color])=><article key={String(label)}><span className={`stat-icon ${color}`}>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></article>)}</section><section className="dashboard-grid"><div className="panel"><PanelTitle title="Consignações recentes" action="Ver todas" onClick={()=>p.setTab("consignacoes")}/><div className="rows">{p.consignments.slice(0,4).map(x=><div className="item-row" key={x.id}><div className="product-icon">◇</div><div className="grow"><b>{x.product}</b><small>{x.place}</small></div><div className="right"><b>{x.quantity} un.</b><Status>{x.status}</Status></div></div>)}</div></div><div className="panel"><PanelTitle title="Orçamentos recentes" action="Ver todos" onClick={()=>p.setTab("orcamentos")}/><div className="rows">{p.quotes.slice(0,4).map(x=><div className="item-row" key={x.id}><div className="grow"><b>{x.customer}</b><small>{x.description}</small></div><div className="right"><b>{money(x.total)}</b><Status>{x.status}</Status></div></div>)}</div></div></section><section className="tip"><span>✦</span><div><b>Tudo sob controle</b><p>Você tem {p.consignedTotal} peças distribuídas em {p.places.length} locais parceiros.</p></div></section></div>}
function Empty({text}:{text:string}){return <div className="empty"><span>◇</span><h3>Nada por aqui ainda</h3><p>{text}</p></div>}
function Products({items,onRemove}:{items:Product[];onRemove:(id:string)=>void}){return <div className="content panel table-panel">{!items.length?<Empty text="Cadastre seu primeiro produto."/>:<><div className="table-head"><span>Produto</span><span>Categoria</span><span>Quantidade</span><span>Venda</span><span/></div>{items.map(x=><div className="table-row" key={x.id}><div><b>{x.name}</b>{x.link&&<a href={x.link} target="_blank">Abrir modelo ↗</a>}</div><span>{x.category}</span><b>{x.quantity} un.</b><b>{money(x.salePrice||0)}</b><button className="more" onClick={()=>onRemove(x.id)}>×</button></div>)}</>}</div>}
function Places({items,consignments,onRemove}:{items:Place[];consignments:Consignment[];onRemove:(id:string)=>void}){return <div className="content cards">{!items.length?<Empty text="Cadastre a primeira loja parceira."/>:items.map(x=><article className="place-card" key={x.id}><span className="place-icon">⌖</span><button className="remove" onClick={()=>onRemove(x.id)}>×</button><h3>{x.name}</h3><p>{x.city||"Cidade não informada"}</p><hr/><small>Contato</small><b>{x.contact||"—"}</b><em>{consignments.filter(c=>c.place===x.name).reduce((n,c)=>n+Number(c.quantity),0)} peças no local</em></article>)}</div>}
function Consignments({items,onRemove}:{items:Consignment[];onRemove:(id:string)=>void}){return <div className="content panel table-panel">{!items.length?<Empty text="Registre o primeiro envio consignado."/>:<><div className="table-head cons"><span>Produto</span><span>Local</span><span>Envio</span><span>Status</span><span/></div>{items.map(x=><div className="table-row cons" key={x.id}><div><b>{x.product}</b><small>{x.quantity} unidades</small></div><span>{x.place}</span><span>{x.date}</span><Status>{x.status}</Status><button className="more" onClick={()=>onRemove(x.id)}>×</button></div>)}</>}</div>}
function Quotes({items,onRemove}:{items:Quote[];onRemove:(id:string)=>void}){return <div className="content panel table-panel">{!items.length?<Empty text="Crie seu primeiro orçamento."/>:<><div className="table-head quote"><span>Cliente / pedido</span><span>Data</span><span>Valor</span><span>Status</span><span/></div>{items.map(x=><div className="table-row quote" key={x.id}><div><b>{x.customer}</b><small>{x.description}</small></div><span>{x.date}</span><b>{money(x.total)}</b><Status>{x.status}</Status><button className="more" onClick={()=>onRemove(x.id)}>×</button></div>)}</>}</div>}
function FormShell({children,onSubmit}:{children:ReactNode;onSubmit:(f:FormData)=>void}){return <form onSubmit={(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();onSubmit(new FormData(e.currentTarget))}}><div className="form-grid">{children}</div><footer><button type="submit" className="primary">Salvar registro</button></footer></form>}
const Input=({label,name,type="text",required=true,placeholder=""}:{label:string;name:string;type?:string;required?:boolean;placeholder?:string})=><label>{label}<input name={name} type={type} required={required} placeholder={placeholder}/></label>;
function ProductForm({onSave}:{onSave:(d:Record<string,string|number>)=>void}){return <FormShell onSubmit={f=>onSave({name:String(f.get("name")),category:String(f.get("category")),quantity:Number(f.get("quantity")),salePrice:Number(f.get("salePrice")),link:String(f.get("link"))})}><Input label="Nome do produto" name="name"/><Input label="Categoria" name="category"/><Input label="Quantidade" name="quantity" type="number"/><Input label="Preço de venda" name="salePrice" type="number"/><label className="full">Link do modelo<input name="link" type="url" placeholder="https://makerworld.com/..."/></label></FormShell>}
function PlaceForm({onSave}:{onSave:(d:Record<string,string|number>)=>void}){return <FormShell onSubmit={f=>onSave({name:String(f.get("name")),contact:String(f.get("contact")),city:String(f.get("city"))})}><Input label="Nome do local" name="name"/><Input label="Pessoa de contato" name="contact" required={false}/><label className="full">Cidade<input name="city"/></label></FormShell>}
function ConsignmentForm({products,places,onSave}:{products:Product[];places:Place[];onSave:(d:Record<string,string|number>)=>void}){return <FormShell onSubmit={f=>onSave({product:String(f.get("product")),place:String(f.get("place")),quantity:Number(f.get("quantity")),status:"Em exposição",date:new Date().toLocaleDateString("pt-BR")})}><label>Produto<select name="product" required>{products.map(x=><option key={x.id}>{x.name}</option>)}</select></label><label>Local<select name="place" required>{places.map(x=><option key={x.id}>{x.name}</option>)}</select></label><Input label="Quantidade enviada" name="quantity" type="number"/></FormShell>}
function QuoteForm({onSave}:{onSave:(d:Record<string,string|number>)=>void}){return <FormShell onSubmit={f=>onSave({customer:String(f.get("customer")),description:String(f.get("description")),total:Number(f.get("total")),status:"Aguardando",date:new Date().toLocaleDateString("pt-BR")})}><Input label="Cliente" name="customer"/><Input label="Valor total" name="total" type="number"/><label className="full">Descrição do pedido<textarea name="description" required rows={3}/></label></FormShell>}
