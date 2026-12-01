"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { FirebaseError } from "firebase/app";
import { getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from "firebase/auth";
import { addDoc, collection, deleteDoc, doc, getDocs, limit, where, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { PartnerAccessForm, PartnerWorkspace, useWorkspaceAccess } from "@/components/partner-workspace";
import { QuickPrice } from "@/components/quick-price";
import { Filaments, FilamentForm, filamentLabel, type Filament } from "@/components/filaments";

type Tab = "tabela" | "calculadora" | "pedidos" | "inicio" | "filamentos" | "produtos" | "consignacoes" | "orcamentos" | "locais";
import { PriceSheet } from "@/components/price-sheet";
import { PricingCalculator } from "@/components/pricing-calculator";
import type { PricingInput } from "@/lib/pricing";

type Theme = "dark" | "light";
type Product = { pricing?: PricingInput; hideFromSheet?: boolean; id: string; name: string; category: string; filamentId?: string; quantity: number; costPrice: number; salePrice: number; link?: string; makerworldId?: string; thumbnailUrl?: string; creatorName?: string; creatorAvatarUrl?: string };
type ImportedModel = Omit<Product, "id" | "category" | "quantity" | "costPrice" | "salePrice"> & { error?: string };
type Place = { id: string; name: string; contact: string; phone: string; city?: string };
type ConsignmentItem = { productId: string; product: string; quantity: number; unitPrice: number };
type Consignment = { id: string; place: string; placeId?: string; items?: ConsignmentItem[]; totalQuantity?: number; totalValue?: number; product?: string; quantity?: number; status: string; date: string; soldQuantity?: number };
type Quote = { id: string; customer: string; description: string; total: number; status: string; date: string };

const demoProducts: Product[] = [
  { id: "p1", name: "Books Read This Year", category: "Contador de leitura", quantity: 3, costPrice: 18, salePrice: 48 },
  { id: "p2", name: "Voronoi Incense Holder XL", category: "Porta-incenso", quantity: 3, costPrice: 14, salePrice: 35 },
  { id: "p3", name: "Stretching Cat Incense Holder", category: "Porta-incenso", quantity: 1, costPrice: 12, salePrice: 32 },
  { id: "p4", name: "Magic Pen Tray", category: "Organizador", quantity: 1, costPrice: 10, salePrice: 28 },
];
const demoPlaces: Place[] = [
  { id: "l1", name: "Livraria do Centro", contact: "Marina", phone: "(11) 99999-1234" },
  { id: "l2", name: "Café & Arte", contact: "Rafael", phone: "(19) 98888-4321" },
];
const demoConsignments: Consignment[] = [
  { id: "c1", place: "Livraria do Centro", items:[{productId:"p1",product:"Books Read This Year",quantity:3,unitPrice:48}], totalQuantity:3,totalValue:144,status: "Em exposição", date: "27/08/2026" },
  { id: "c2", place: "Café & Arte", items:[{productId:"p2",product:"Voronoi Incense Holder XL",quantity:2,unitPrice:35}],totalQuantity:2,totalValue:70,status: "Em exposição", date: "25/08/2026" },
];
const demoQuotes: Quote[] = [
  { id: "o1", customer: "Ana Paula", description: "Kit marcadores personalizados", total: 120, status: "Aguardando", date: "28/08/2026" },
  { id: "o2", customer: "João", description: "3 vasos decorativos", total: 165, status: "Aprovado", date: "26/08/2026" },
];
const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: "inicio", label: "Visão geral", icon: "⌂" }, { id: "produtos", label: "Produtos", icon: "◇" },
  { id: "consignacoes", label: "Consignações", icon: "↔" }, { id: "orcamentos", label: "Orçamentos", icon: "▤" },
  { id: "tabela", label: "Tabela de preços", icon: "▤" },
  { id: "calculadora", label: "Calculadora", icon: "⌗" },
  { id: "filamentos", label: "Filamentos", icon: "◉" },
  { id: "pedidos", label: "Pedidos dos locais", icon: "▤" },
  { id: "locais", label: "Locais", icon: "⌖" },
];
const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const phoneDigits=(value:string)=>value.replace(/\D/g,"").replace(/^55(?=\d{11}$)/,"").slice(0,11);
const formatPhone=(value:string)=>{const digits=phoneDigits(value);if(digits.length<=2)return digits?`(${digits}`:"";if(digits.length<=7)return `(${digits.slice(0,2)}) ${digits.slice(2)}`;return `(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`};
const consignmentQuantity=(item:Consignment)=>Number(item.totalQuantity??item.quantity??0);
const consignmentRemaining=(item:Consignment)=>Math.max(0,consignmentQuantity(item)-(item.soldQuantity||0));
const consignmentValue=(item:Consignment)=>Number(item.totalValue??item.items?.reduce((sum,entry)=>sum+entry.quantity*entry.unitPrice,0)??0);

function Logo() { return <div className="logo"><Image src="/Gaiguer3D-fundotransparente.png" alt="Gaiguer 3D" width={284} height={222} priority /></div>; }
function Status({ children }: { children: ReactNode }) { const key = String(children).toLowerCase(); return <span className={`status ${key.includes("aprov") ? "green" : key.includes("aguard") ? "amber" : "blue"}`}>{children}</span>; }
function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <div className="modal-backdrop" onMouseDown={onClose}><section className="modal" onMouseDown={(e) => e.stopPropagation()}><header><div><small>{title.startsWith("Editar")?"ATUALIZAR REGISTRO":"NOVO REGISTRO"}</small><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar">×</button></header>{children}</section></div>; }
function DeleteDialog({label,busy,error,onCancel,onConfirm}:{label:string;busy:boolean;error:string;onCancel:()=>void;onConfirm:()=>void}){return <div className="modal-backdrop" onMouseDown={()=>{if(!busy)onCancel()}}><section className="delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" onMouseDown={event=>event.stopPropagation()}><span className="delete-icon">!</span><h2 id="delete-title">Excluir {label}?</h2><p>Esta ação é permanente e o registro não poderá ser recuperado.</p>{error&&<p className="login-error" role="alert">{error}</p>}<footer><button className="secondary" onClick={onCancel} disabled={busy}>Cancelar</button><button className="danger" onClick={onConfirm} disabled={busy}>{busy?"Excluindo…":"Sim, excluir"}</button></footer></section></div>}
function ImageViewer({product,onClose}:{product:Product;onClose:()=>void}){return <div className="image-viewer" onClick={onClose}><button aria-label="Fechar">×</button><div onClick={event=>event.stopPropagation()}>{product.thumbnailUrl&&<Image src={product.thumbnailUrl} alt={product.name} width={1200} height={900}/>}<footer><b>{product.name}</b>{product.creatorName&&<span>por {product.creatorName}</span>}</footer></div></div>}

export default function Home() {
  const [tab, setTab] = useState<Tab>("inicio"); const [user, setUser] = useState<User | null>(null);
  const accessState = useWorkspaceAccess(user);
  const [accessPlace, setAccessPlace] = useState<Place|null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured); const [mobileMenu, setMobileMenu] = useState(false);
  const [loginError, setLoginError] = useState(""); const [loginBusy, setLoginBusy] = useState(false);
  const [theme, setTheme] = useState<Theme>("dark");
  const [modal, setModal] = useState<"filament" | "product" | "place" | "consignment" | "quote" | "import" | null>(null);
  const [pendingDelete,setPendingDelete]=useState<{kind:"products"|"places"|"consignments"|"quotes";id:string;label:string}|null>(null);const [deleteBusy,setDeleteBusy]=useState(false);
  const [editingProduct,setEditingProduct]=useState<Product|null>(null);const [viewingProduct,setViewingProduct]=useState<Product|null>(null);
  const [filaments, setFilaments] = useState<Filament[]>([]);
  const [editingFilament, setEditingFilament] = useState<Filament|null>(null);
  const [products, setProducts] = useState<Product[]>(isFirebaseConfigured ? [] : demoProducts); const [places, setPlaces] = useState<Place[]>(isFirebaseConfigured ? [] : demoPlaces);
  const [consignments, setConsignments] = useState<Consignment[]>(isFirebaseConfigured ? [] : demoConsignments); const [quotes, setQuotes] = useState<Quote[]>(isFirebaseConfigured ? [] : demoQuotes);

  const [dataState, setDataState] = useState({ uid: "", ready: false, error: "" });
  const [deleteError, setDeleteError] = useState("");
  const deleteLock = useRef(false);

  useEffect(() => { if (!auth) return; getRedirectResult(auth).catch(error=>setLoginError(authErrorMessage(error))); return onAuthStateChanged(auth, (next) => { setProducts([]); setPlaces([]); setConsignments([]); setQuotes([]); setFilaments([]); setModal(null); setEditingProduct(null); setEditingFilament(null); setViewingProduct(null); setAccessPlace(null); setPendingDelete(null); setDataState({ uid: "", ready: false, error: "" }); setUser(next); setAuthReady(true); }); }, []);
  useEffect(() => {
    const saved = localStorage.getItem("gaiguer-theme") as Theme | null;
    const nextTheme = saved === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    queueMicrotask(() => setTheme(nextTheme));
  }, []);
  useEffect(() => {
    if (!db || !user || !accessState.admin) return;
    let active = true;
    const loaded = new Set<string>();
    let failed = false;
    function subscribe<T>(name: string, setter: (items: T[]) => void) {
      return listen<T>(user!.uid, name, items => {
        if (!active) return;
        setter(items); loaded.add(name);
        if (!failed) setDataState({ uid: user!.uid, ready: loaded.size === 5, error: "" });
      }, () => {
        if (!active) return;
        failed = true;
        setDataState({ uid: user!.uid, ready: false, error: "Não foi possível carregar os dados. Verifique a conexão e as permissões e recarregue a página." });
      });
    }
    const stops = [subscribe<Filament>("filaments", setFilaments), subscribe<Product>("products", setProducts), subscribe<Place>("places", setPlaces), subscribe<Consignment>("consignments", setConsignments), subscribe<Quote>("quotes", setQuotes)];
    return () => { active = false; stops.forEach(stop => stop()); };
  }, [user, accessState.admin]);

  const consignedTotal = useMemo(() => consignments.reduce((sum,x)=>sum+consignmentRemaining(x),0),[consignments]);
  const quoteTotal = useMemo(() => quotes.filter(x=>x.status!=="Recusado").reduce((sum,x)=>sum+Number(x.total||0),0),[quotes]);
  async function enter(){
    if(!auth)return;
    setLoginError("");setLoginBusy(true);
    try { await signInWithPopup(auth,new GoogleAuthProvider()); }
    catch(error){
      const code=error instanceof FirebaseError?error.code:"";
      if(code==="auth/popup-blocked"){await signInWithRedirect(auth,new GoogleAuthProvider());return;}
      if(code!=="auth/cancelled-popup-request"&&code!=="auth/popup-closed-by-user") setLoginError(authErrorMessage(error));
    } finally { setLoginBusy(false); }
  }
  function toggleTheme(){const next=theme==="dark"?"light":"dark";setTheme(next);document.documentElement.dataset.theme=next;localStorage.setItem("gaiguer-theme",next);}
  if(!authReady) return <main className="loading">Preparando seu ateliê…</main>;
  if(isFirebaseConfigured&&!user) return <Login onLogin={enter} error={loginError} busy={loginBusy}/>;

  if(user && accessState.error) return <main className="loading"><div><p role="alert">{accessState.error}</p><button className="secondary" onClick={()=>auth&&signOut(auth)}>Sair</button></div></main>;
  if(user && (accessState.admin === undefined || accessState.access === undefined)) return <main className="loading">Verificando seu acesso…</main>;
  if(user && !accessState.admin) {
    if(accessState.access) return <PartnerWorkspace key={user.uid+accessState.access.ownerUid+accessState.access.placeId} user={user} access={accessState.access} onSignOut={()=>{if(auth)void signOut(auth)}}/>;
    return <main className="loading"><div className="panel partner-section"><h2>Aguardando vínculo com um local</h2><p>Peça ao ateliê para vincular o e-mail {user.email} ao seu local de consignação.</p><button className="secondary" onClick={()=>auth&&signOut(auth)}>Sair</button></div></main>;
  }

  if (user && (dataState.uid !== user.uid || !dataState.ready)) return <main className="loading"><div><p role={dataState.error ? "alert" : "status"}>{dataState.error || "Carregando seu ateliê…"}</p>{dataState.error && <button className="secondary" onClick={() => window.location.reload()}>Tentar novamente</button>}<button className="secondary" onClick={() => auth && signOut(auth)}>Sair</button></div></main>;

  async function add(kind:"filaments"|"products"|"places"|"consignments"|"quotes",data:Record<string,unknown>,close=true){
    if(db&&user) await addDoc(collection(db,"users",user.uid,kind),{...data,createdAt:serverTimestamp()});
    else { const item={id:crypto.randomUUID(),...data}; if(kind==="filaments")setFilaments(o=>[item as Filament,...o]); if(kind==="products")setProducts(o=>[item as Product,...o]);if(kind==="places")setPlaces(o=>[item as Place,...o]);if(kind==="consignments")setConsignments(o=>[item as Consignment,...o]);if(kind==="quotes")setQuotes(o=>[item as Quote,...o]); }
    if(close)setModal(null);
  }
  async function importProducts(items:ImportedModel[]){for(const item of items){if(item.error||products.some(product=>product.makerworldId===item.makerworldId))continue;await add("products",{name:item.name,category:"Sem categoria",quantity:0,costPrice:0,salePrice:0,link:item.link||"",makerworldId:item.makerworldId||"",thumbnailUrl:item.thumbnailUrl||"",creatorName:item.creatorName||"",creatorAvatarUrl:item.creatorAvatarUrl||""},false)}setModal(null);}
  async function saveProduct(product:Product,data:Record<string,unknown>){if(db&&user)await updateDoc(doc(db,"users",user.uid,"products",product.id),{...data,updatedAt:serverTimestamp()});else setProducts(old=>old.map(item=>item.id===product.id?{...item,...data} as Product:item));setEditingProduct(null);}
  async function saveFilament(filament:Filament,data:Record<string,unknown>){if(db&&user)await updateDoc(doc(db,"users",user.uid,"filaments",filament.id),{...data,updatedAt:serverTimestamp()});else setFilaments(old=>old.map(item=>item.id===filament.id?{...item,...data} as Filament:item));setEditingFilament(null);}
  function askRemove(kind:"products"|"places"|"consignments"|"quotes",id:string,label:string){setDeleteError("");setPendingDelete({kind,id,label})}
  async function confirmRemove(){if(!pendingDelete || deleteLock.current)return;const {kind,id}=pendingDelete;deleteLock.current=true;setDeleteBusy(true);setDeleteError("");try{
    if(kind === "places") {
      const place = places.find(item => item.id === id);
      if(consignments.some(item => item.placeId === id || (!item.placeId && item.place === place?.name))) throw new Error("Este local possui consignações. Preserve o local para manter o histórico.");
      if(db && user) {
        const linked = await Promise.all([
          getDocs(query(collection(db,"partnerAccess"),where("ownerUid","==",user.uid),where("placeId","==",id),limit(1))),
          getDocs(query(collection(db,"users",user.uid,"requests"),where("placeId","==",id),limit(1))),
          getDocs(query(collection(db,"users",user.uid,"consignments"),where("placeId","==",id),limit(1))),
        ]);
        if(linked.some(snapshot => !snapshot.empty)) throw new Error("Este local possui editores, pedidos ou consignações vinculados. Preserve o histórico e remova os acessos antes de excluir um local sem registros.");
      }
    }
    if(db&&user)await deleteDoc(doc(db,"users",user.uid,kind,id));else{if(kind==="products")setProducts(o=>o.filter(x=>x.id!==id));if(kind==="places")setPlaces(o=>o.filter(x=>x.id!==id));if(kind==="consignments")setConsignments(o=>o.filter(x=>x.id!==id));if(kind==="quotes")setQuotes(o=>o.filter(x=>x.id!==id));}setPendingDelete(null)}catch(error){setDeleteError(error instanceof Error ? error.message : "Não foi possível excluir.")}finally{deleteLock.current=false;setDeleteBusy(false)}}
  const role="Administrador";
  const titles:Record<Tab,[string,string]>={tabela:["Tabela de preços","Prepare uma tabela para imprimir e expor."],calculadora:["Calculadora de preço","Transforme os custos de impressão em um preço de venda."],pedidos:["Pedidos dos locais","Aprove solicitações e acompanhe as vendas de cada parceiro."],filamentos:["Filamentos","Cadastre as cores e materiais que você tem no ateliê."],inicio:["Olá, Pam!","Aqui está um resumo do seu ateliê hoje."],produtos:["Produtos","Seu catálogo de modelos e peças 3D."],consignacoes:["Consignações","Acompanhe cada peça fora do ateliê."],orcamentos:["Orçamentos","Organize pedidos e oportunidades de venda."],locais:["Locais parceiros","Lojas e espaços que recebem suas peças."]};

  return <div className="app-shell"><aside className={mobileMenu?"sidebar open":"sidebar"}><Logo/><nav>{tabs.map(item=><button key={item.id} className={tab===item.id?"active":""} onClick={()=>{setTab(item.id);setMobileMenu(false)}}><span>{item.icon}</span>{item.label}</button>)}</nav><div className="sidebar-bottom">{!isFirebaseConfigured&&<div className="demo-note"><b>Modo demonstração</b><span>Sem login e sem gravação na nuvem. Os dados somem ao recarregar.</span></div>}<button className="theme-toggle" onClick={toggleTheme} aria-label={`Ativar modo ${theme==="dark"?"claro":"escuro"}`}><span>{theme==="dark"?"☀":"☾"}</span><b>Modo {theme==="dark"?"claro":"escuro"}</b><i aria-hidden="true"><em/></i></button><div className="profile"><div className="avatar">{user?.displayName?.[0]||"P"}</div><div><b>{user?.displayName||"Pam"}</b><small>{user?.email||"Ateliê local"}</small><span className={`role-badge ${role.toLowerCase()}`}>{role}</span></div>{user&&<button onClick={()=>auth&&signOut(auth)} title="Sair">↗</button>}</div></div></aside>
    <main className="main"><header className="topbar"><button className="menu" onClick={()=>setMobileMenu(!mobileMenu)}>☰</button><div><h1>{titles[tab][0]}</h1><p>{titles[tab][1]}</p></div><div className="top-actions">{tab==="produtos"&&<button className="secondary" onClick={()=>setModal("import")}>⇩ <span>Importar links</span></button>}{tab!=="pedidos"&&tab!=="calculadora"&&tab!=="tabela"&&<button className="primary" onClick={()=>setModal(tab==="filamentos"?"filament":tab==="locais"?"place":tab==="consignacoes"?"consignment":tab==="orcamentos"?"quote":"product")}>＋ <span>Novo {tab==="filamentos"?"filamento":tab==="locais"?"local":tab==="consignacoes"?"envio":tab==="orcamentos"?"orçamento":"produto"}</span></button>}</div></header>
      {tab==="tabela"&&<PriceSheet products={products} onToggle={async(id,hidden)=>{const product=products.find(item=>item.id===id);if(product)await saveProduct(product,{hideFromSheet:hidden})}} onPrice={async(id,price)=>{const product=products.find(item=>item.id===id);if(!product)throw new Error("Produto não encontrado");await saveProduct(product,{salePrice:price})}}/>} {tab==="calculadora"&&<QuickPrice products={products} filaments={filaments} onUpdate={async(id,data)=>{const product=products.find(item=>item.id===id);if(!product)throw new Error("Produto não encontrado");await saveProduct(product,{...data,hideFromSheet:false})}} onCreate={(name,data)=>add("products",{name,category:"Sem categoria",quantity:0,link:"",...data},false)}/>} {tab==="calculadora"&&<PricingCalculator products={products} filaments={filaments} onApply={async(id,data)=>{const product=products.find(item=>item.id===id);if(!product)throw new Error("Produto não encontrado");await saveProduct(product,data)}}/>} {tab==="pedidos"&&<PartnerWorkspace user={user} admin places={places}/>} {tab==="filamentos"&&<Filaments items={filaments} onEdit={setEditingFilament}/>} {tab==="inicio"&&<Dashboard products={products} places={places} consignments={consignments} quotes={quotes} consignedTotal={consignedTotal} quoteTotal={quoteTotal} setTab={setTab}/>} {tab==="produtos"&&<Products items={products} filaments={filaments} onEdit={setEditingProduct} onView={setViewingProduct} onRemove={(id,label)=>askRemove("products",id,label)}/>} {tab==="locais"&&<Places onAccess={setAccessPlace} items={places} consignments={consignments} onRemove={(id,label)=>askRemove("places",id,label)}/>} {tab==="consignacoes"&&<Consignments items={consignments} onRemove={(id,label)=>askRemove("consignments",id,label)}/>} {tab==="orcamentos"&&<Quotes items={quotes} onRemove={(id,label)=>askRemove("quotes",id,label)}/>}</main>
    {accessPlace&&<Modal title="Editor do local" onClose={()=>setAccessPlace(null)}>{user?<PartnerAccessForm ownerUid={user.uid} place={accessPlace}/>:<p className="partner-section">Entre com sua conta para vincular um Editor.</p>}</Modal>} {mobileMenu&&<div className="menu-shade" onClick={()=>setMobileMenu(false)}/>} {modal==="filament"&&<Modal title="Cadastrar filamento" onClose={()=>setModal(null)}><FilamentForm onSave={(d,another)=>add("filaments",d,!another)} onCancel={()=>setModal(null)}/></Modal>} {editingFilament&&<Modal title="Editar filamento" onClose={()=>setEditingFilament(null)}><FilamentForm filament={editingFilament} onSave={d=>saveFilament(editingFilament,d)} onCancel={()=>setEditingFilament(null)}/></Modal>} {modal==="product"&&<Modal title="Cadastrar produto" onClose={()=>setModal(null)}><ProductForm filaments={filaments} products={products} onSave={d=>add("products",d)}/></Modal>} {modal==="place"&&<Modal title="Cadastrar local" onClose={()=>setModal(null)}><PlaceForm onSave={d=>add("places",d)}/></Modal>} {modal==="consignment"&&<Modal title="Registrar consignação" onClose={()=>setModal(null)}><ConsignmentForm products={products} places={places} onSave={d=>add("consignments",d)}/></Modal>} {modal==="quote"&&<Modal title="Criar orçamento" onClose={()=>setModal(null)}><QuoteForm onSave={d=>add("quotes",d)}/></Modal>} {modal==="import"&&<Modal title="Importar do MakerWorld" onClose={()=>setModal(null)}><ImportForm existingIds={products.map(x=>x.makerworldId).filter(Boolean) as string[]} onSave={importProducts}/></Modal>} {editingProduct&&<Modal title="Editar produto" onClose={()=>setEditingProduct(null)}><ProductForm filaments={filaments} products={products} product={editingProduct} onSave={data=>saveProduct(editingProduct,data)}/></Modal>} {viewingProduct&&<ImageViewer product={viewingProduct} onClose={()=>setViewingProduct(null)}/>} {pendingDelete&&<DeleteDialog error={deleteError} label={pendingDelete.label} busy={deleteBusy} onCancel={()=>setPendingDelete(null)} onConfirm={confirmRemove}/>}</div>;
}

function authErrorMessage(error:unknown){const code=error instanceof FirebaseError?error.code:"";if(code==="auth/unauthorized-domain")return `Este domínio não está autorizado no Firebase (${window.location.hostname}). Adicione-o em Authentication › Settings › Authorized domains.`;if(code==="auth/operation-not-allowed")return "O login Google não está habilitado no Firebase Authentication.";if(code==="auth/invalid-api-key"||code==="auth/api-key-not-valid.-please-pass-a-valid-api-key.")return "A chave do Firebase configurada na Vercel é inválida.";if(code==="auth/network-request-failed")return "Falha de rede ao acessar o Google. Verifique sua conexão e tente novamente.";return `Não foi possível entrar com o Google${code?` (${code})`:""}. Tente novamente.`}

function listen<T>(uid:string,name:string,setter:(items:T[])=>void,onError:()=>void){if(!db)return()=>undefined;return onSnapshot(query(collection(db,"users",uid,name),orderBy("createdAt","desc")),snap=>setter(snap.docs.map(x=>({id:x.id,...x.data()})as T)),onError);}
function Login({onLogin,error,busy}:{onLogin:()=>Promise<void>;error:string;busy:boolean}){return <main className="login"><section><Logo/><h1>Seu ateliê, organizado.</h1><p>Produtos, orçamentos e consignações em um só lugar — simples como deve ser.</p><button className="google" onClick={onLogin} disabled={busy}><b>G</b> {busy?"Conectando…":"Continuar com Google"}</button>{error&&<div className="login-error" role="alert">{error}</div>}<small>Seus dados ficam protegidos na sua conta.</small></section></main>}
function PanelTitle({title,action,onClick}:{title:string;action:string;onClick:()=>void}){return <header className="panel-title"><h2>{title}</h2><button onClick={onClick}>{action} →</button></header>}
function Dashboard(p:{products:Product[];places:Place[];consignments:Consignment[];quotes:Quote[];consignedTotal:number;quoteTotal:number;setTab:(t:Tab)=>void}){const cards=[["Produtos cadastrados",p.products.length,"◇","peach"],["Peças em consignação",p.consignedTotal,"↔","blue"],["Locais parceiros",p.places.length,"⌖","sage"],["Em orçamentos",money(p.quoteTotal),"▤","gold"]];return <div className="content"><section className="stats">{cards.map(([label,value,icon,color])=><article key={String(label)}><span className={`stat-icon ${color}`}>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></article>)}</section><section className="dashboard-grid"><div className="panel"><PanelTitle title="Consignações recentes" action="Ver todas" onClick={()=>p.setTab("consignacoes")}/><div className="rows">{p.consignments.slice(0,4).map(x=><div className="item-row" key={x.id}><div className="product-icon">◇</div><div className="grow"><b>{x.place}</b><small>{x.items?.map(item=>item.product).join(", ")||x.product}</small></div><div className="right"><b>{consignmentQuantity(x)} un. · {money(consignmentValue(x))}</b><Status>{consignmentQuantity(x)>0&&x.soldQuantity===consignmentQuantity(x)?"Tudo vendido":x.status}</Status></div></div>)}</div></div><div className="panel"><PanelTitle title="Orçamentos recentes" action="Ver todos" onClick={()=>p.setTab("orcamentos")}/><div className="rows">{p.quotes.slice(0,4).map(x=><div className="item-row" key={x.id}><div className="grow"><b>{x.customer}</b><small>{x.description}</small></div><div className="right"><b>{money(x.total)}</b><Status>{x.status}</Status></div></div>)}</div></div></section><section className="tip"><span>✦</span><div><b>Tudo sob controle</b><p>Você tem {p.consignedTotal} peças distribuídas em {new Set(p.consignments.filter(item=>consignmentRemaining(item)>0).map(item=>item.placeId||item.place)).size} locais.</p></div></section></div>}
function Empty({text}:{text:string}){return <div className="empty"><span>◇</span><h3>Nada por aqui ainda</h3><p>{text}</p></div>}
function Products({items,filaments,onEdit,onView,onRemove}:{items:Product[];filaments:Filament[];onEdit:(item:Product)=>void;onView:(item:Product)=>void;onRemove:(id:string,label:string)=>void}){return <div className="content panel table-panel">{!items.length?<Empty text="Cadastre seu primeiro produto."/>:<><div className="table-head products"><span>Produto</span><span>Cor / Filamento</span><span>Estoque</span><span>Custo</span><span>Venda</span><span/></div>{items.map(x=><div className="table-row products" key={x.id}><div className="product-cell">{x.thumbnailUrl&&<button className="thumbnail-button" onClick={()=>onView(x)} title="Ampliar imagem"><Image src={x.thumbnailUrl} alt="" width={52} height={52}/></button>}<div><b>{x.name}</b>{x.creatorName&&<small>por {x.creatorName}</small>}{x.link&&<a href={x.link} target="_blank">Abrir modelo ↗</a>}</div></div><button className="editable-value" onClick={()=>onEdit(x)}>{filaments.find(f=>f.id===x.filamentId)?filamentLabel(filaments.find(f=>f.id===x.filamentId)!):"Não definido"}</button><button className="editable-value" onClick={()=>onEdit(x)}><b>{x.quantity} un.</b></button><button className="editable-value" onClick={()=>onEdit(x)}><b>{money(x.costPrice||0)}</b></button><button className="editable-value" onClick={()=>onEdit(x)}><b>{money(x.salePrice||0)}</b></button><div className="row-actions"><button onClick={()=>onEdit(x)} title="Editar">Editar</button><button className="more" onClick={()=>onRemove(x.id,x.name)} title="Excluir">×</button></div></div>)}</>}</div>}
function Places({items,consignments,onRemove,onAccess}:{onAccess:(place:Place)=>void;items:Place[];consignments:Consignment[];onRemove:(id:string,label:string)=>void}){return <div className="content cards">{!items.length?<Empty text="Cadastre a primeira loja parceira."/>:items.map(x=>{const digits=phoneDigits(x.phone||"");return <article className="place-card" key={x.id}><span className="place-icon">⌖</span><button className="remove" onClick={()=>onRemove(x.id,x.name)}>×</button><h3>{x.name}</h3><hr/><div className="place-contact"><div><small>Pessoa de contato</small><b>{x.contact||"—"}</b></div><div><small>Telefone</small>{digits.length===11?<a className="whatsapp-link" href={`https://wa.me/55${digits}`} target="_blank" rel="noopener noreferrer"><b>{formatPhone(digits)}</b><span>WhatsApp ↗</span></a>:<b>{x.phone?formatPhone(x.phone):"—"}</b>}</div></div><em>{consignments.filter(c=>c.placeId===x.id||(!c.placeId&&c.place===x.name)).reduce((n,c)=>n+consignmentRemaining(c),0)} peças no local</em><button className="secondary partner-access-button" onClick={()=>onAccess(x)}>Gerenciar Editor</button></article>})}</div>}
function Consignments({items,onRemove}:{items:Consignment[];onRemove:(id:string,label:string)=>void}){return <div className="content consignment-grid">{!items.length?<div className="panel"><Empty text="Cadastre um local e registre o primeiro envio consignado."/></div>:items.map(x=><article className="consignment-card" key={x.id}><header><div><small>LOCAL PARCEIRO</small><h2>{x.place}</h2></div><Status>{consignmentQuantity(x)>0&&x.soldQuantity===consignmentQuantity(x)?"Tudo vendido":x.status}</Status><button className="remove" onClick={()=>onRemove(x.id,`consignação de ${x.place}`)}>×</button></header><div className="consignment-items">{x.items?.length?x.items.map((entry,index)=><div key={`${entry.productId}-${index}`}><span>{entry.quantity}×</span><b>{entry.product}</b><em>{money(entry.unitPrice)} un.</em><strong>{money(entry.quantity*entry.unitPrice)}</strong></div>):<div><span>{x.quantity}×</span><b>{x.product}</b></div>}</div><footer><div><small>ENVIADO EM</small><b>{x.date}</b></div><div><small>PEÇAS / VENDIDAS</small><b>{consignmentQuantity(x)} / {x.soldQuantity||0}</b></div><div><small>VALOR CONSIGNADO</small><strong>{money(consignmentValue(x))}</strong></div></footer></article>)}</div>}
function Quotes({items,onRemove}:{items:Quote[];onRemove:(id:string,label:string)=>void}){return <div className="content panel table-panel">{!items.length?<Empty text="Crie seu primeiro orçamento."/>:<><div className="table-head quote"><span>Cliente / pedido</span><span>Data</span><span>Valor</span><span>Status</span><span/></div>{items.map(x=><div className="table-row quote" key={x.id}><div><b>{x.customer}</b><small>{x.description}</small></div><span>{x.date}</span><b>{money(x.total)}</b><Status>{x.status}</Status><button className="more" onClick={()=>onRemove(x.id,`orçamento de ${x.customer}`)}>×</button></div>)}</>}</div>}
function FormShell({children,onSubmit}:{children:ReactNode;onSubmit:(f:FormData)=>void|Promise<void>}){
  const [saving,setSaving]=useState(false);const [error,setError]=useState("");
  return <form onSubmit={async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();if(saving)return;const data=new FormData(e.currentTarget);setSaving(true);setError("");try{await onSubmit(data)}catch{setError("Não foi possível salvar. Confira os campos e tente novamente.")}finally{setSaving(false)}}}><div className="form-grid">{children}</div>{error&&<p className="login-error" role="alert">{error}</p>}<footer><button type="submit" className="primary" disabled={saving}>{saving?"Salvando…":"Salvar registro"}</button></footer></form>
}
const Input=({label,name,type="text",required=true,placeholder="",defaultValue}:{label:string;name:string;type?:string;required?:boolean;placeholder?:string;defaultValue?:string|number})=><label>{label}<input name={name} type={type} min={type==="number"?0:undefined} step={type==="number"?(name==="quantity"?1:"0.01"):undefined} required={required} placeholder={placeholder} defaultValue={defaultValue}/></label>;
function ImportForm({existingIds,onSave}:{existingIds:string[];onSave:(items:ImportedModel[])=>Promise<void>}){
  const [text,setText]=useState("");const [models,setModels]=useState<ImportedModel[]>([]);const [loading,setLoading]=useState(false);const [saving,setSaving]=useState(false);const [error,setError]=useState("");
  function links(){const found=text.match(/https:\/\/(?:www\.)?makerworld\.com\/[^\s\]\)]+/g)||[];const byId=new Map<string,string>();for(const link of found){const id=link.match(/\/models\/(\d+)/)?.[1];if(id&&!byId.has(id))byId.set(id,link)}return [...byId.values()]}
  async function preview(){const urls=links();if(!urls.length){setError("Cole pelo menos um link válido do MakerWorld.");return}setLoading(true);setError("");setModels([]);try{const loaded:ImportedModel[]=[];for(let index=0;index<urls.length;index+=10){const response=await fetch("/api/makerworld",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({urls:urls.slice(index,index+10)})});if(!response.ok)throw new Error();const data=await response.json() as {models:ImportedModel[]};loaded.push(...data.models);setModels([...loaded])}}catch{setError("A consulta foi interrompida. Tente novamente.")}finally{setLoading(false)}}
  const available=models.filter(x=>!x.error&&!existingIds.includes(x.makerworldId||""));
  if(models.length)return <div className="import-preview"><div className="import-summary"><b>{models.length} modelos encontrados</b><span>{available.length} prontos para importar</span></div><div className="import-list">{models.map((model,index)=><article key={model.makerworldId||index} className={model.error?"failed":""}>{model.thumbnailUrl?<Image src={model.thumbnailUrl} alt="" width={58} height={58}/>:<span className="image-placeholder">◇</span>}<div><b>{model.name||`Modelo ${model.makerworldId||""}`}</b><small>{model.error||model.creatorName||"Criador não informado"}</small></div>{existingIds.includes(model.makerworldId||"")&&<em>Já cadastrado</em>}</article>)}</div>{error&&<p className="login-error" role="alert">{error}</p>}<footer className="import-footer"><button className="secondary" disabled={saving||loading} onClick={()=>setModels([])}>← Voltar</button><button className="primary" disabled={!available.length||saving||loading} onClick={async()=>{if(saving)return;setSaving(true);setError("");try{await onSave(available)}catch{setError("A importação foi interrompida. Os modelos já salvos serão ignorados ao tentar novamente.")}finally{setSaving(false)}}}>{saving?"Salvando…":`Importar ${available.length} modelos`}</button></footer></div>;
  return <div className="import-form"><p>Cole todos os links abaixo. Links repetidos serão removidos automaticamente.</p><textarea value={text} onChange={e=>setText(e.target.value)} rows={9} placeholder={"https://makerworld.com/en/models/...\nhttps://makerworld.com/pt/models/..."}/><div className="import-meta"><span>{links().length} modelos únicos identificados</span>{error&&<b>{error}</b>}</div><footer><button className="primary" onClick={preview} disabled={loading}>{loading?"Buscando modelos…":"Buscar informações"}</button></footer></div>
}
function ProductForm({product,products,filaments,onSave}:{product?:Product;products:Product[];filaments:Filament[];onSave:(d:Record<string,string|number>)=>Promise<void>}){
  const categories=Array.from(new Set(products.map(item=>item.category?.trim()).filter(value=>value&&value!=="Sem categoria"))).sort((a,b)=>a.localeCompare(b,"pt-BR"));
  return <FormShell onSubmit={f=>onSave({name:String(f.get("name")).trim(),category:String(f.get("category")).trim(),filamentId:String(f.get("filamentId")||""),quantity:Number(f.get("quantity")),costPrice:Number(f.get("costPrice")),salePrice:Number(f.get("salePrice")),link:String(f.get("link"))})}>
    <Input label="Nome do produto" name="name" defaultValue={product?.name}/>
    <label>Cor / Filamento<select name="filamentId" defaultValue={product?.filamentId||""}><option value="">Não definido</option>{product?.filamentId&&!filaments.some(item=>item.id===product.filamentId)&&<option value={product.filamentId}>Filamento indisponível</option>}{[...filaments].sort((a,b)=>filamentLabel(a).localeCompare(filamentLabel(b),"pt-BR")).map(item=><option key={item.id} value={item.id}>{filamentLabel(item)}</option>)}</select>{!filaments.length&&<small className="field-help">Cadastre suas cores no menu Filamentos para selecionar aqui.</small>}</label>
    <label>Categoria (opcional)<input name="category" list="product-categories" defaultValue={product?.category==="Sem categoria"?"":product?.category} placeholder="Selecione uma sugestão ou digite"/><datalist id="product-categories">{categories.map(category=><option key={category} value={category}/>)}</datalist></label>
    <Input label="Quantidade" name="quantity" type="number" defaultValue={product?.quantity}/>
    <Input label="Preço de custo" name="costPrice" type="number" defaultValue={product?.costPrice}/>
    <Input label="Preço de venda" name="salePrice" type="number" defaultValue={product?.salePrice}/>
    <Input label="Link do modelo" name="link" type="url" required={false} placeholder="https://makerworld.com/..." defaultValue={product?.link}/>
  </FormShell>
}
function PlaceForm({onSave}:{onSave:(d:Record<string,string|number>)=>void}){const [phone,setPhone]=useState("");return <FormShell onSubmit={f=>onSave({name:String(f.get("name")).trim(),contact:String(f.get("contact")).trim(),phone:phoneDigits(String(f.get("phone")))})}><label className="full">Nome do local<input name="name" required placeholder="Ex.: Livraria Central"/></label><Input label="Nome da pessoa" name="contact" placeholder="Ex.: Milena"/><label>Celular<input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={15} pattern="\(\d{2}\) 9\d{4}-\d{4}" title="Informe um celular com DDD e 9 dígitos" value={phone} placeholder="(11) 99999-9999" onChange={event=>{const digits=phoneDigits(event.target.value);setPhone(formatPhone(digits));event.currentTarget.setCustomValidity("")}} onBlur={event=>event.currentTarget.setCustomValidity(/^\d{2}9\d{8}$/.test(phoneDigits(phone))?"":"Informe um celular com DDD e 9 dígitos.")}/><small className="field-help">DDD + celular iniciado em 9</small></label></FormShell>}
function ConsignmentForm({products,places,onSave}:{products:Product[];places:Place[];onSave:(d:Record<string,unknown>)=>Promise<void>}){
  const [saving,setSaving]=useState(false);const [error,setError]=useState("");const lock=useRef(false);
  const first=products[0];const [placeId,setPlaceId]=useState(places[0]?.id||"");const [rows,setRows]=useState([{productId:first?.id||"",quantity:1,unitPrice:first?.salePrice||0}]);
  function change(index:number,patch:Partial<(typeof rows)[number]>){setRows(old=>old.map((row,rowIndex)=>rowIndex===index?{...row,...patch}:row))}
  const totalQuantity=rows.reduce((sum,row)=>sum+Number(row.quantity||0),0);const totalValue=rows.reduce((sum,row)=>sum+Number(row.quantity||0)*Number(row.unitPrice||0),0);const place=places.find(item=>item.id===placeId);
  if(!places.length)return <div className="consignment-empty"><span>⌖</span><h3>Cadastre um local primeiro</h3><p>Abra o menu “Locais”, cadastre seus três pontos parceiros e depois volte para registrar as peças.</p></div>;
  return <form className="consignment-form" onSubmit={async event=>{event.preventDefault();if(lock.current)return;const items=rows.map(row=>{const product=products.find(item=>item.id===row.productId);return{productId:row.productId,product:product?.name||"Produto",quantity:Number(row.quantity),unitPrice:Number(row.unitPrice)}});if(!place||items.some(item=>!products.some(p=>p.id===item.productId)||!Number.isInteger(item.quantity)||item.quantity<1||!Number.isFinite(item.unitPrice)||item.unitPrice<0)){setError("Confira o local, os produtos e as quantidades.");return}lock.current=true;setSaving(true);setError("");try{await onSave({placeId,place:place.name,items,totalQuantity,totalValue,status:"Em exposição",date:new Date().toLocaleDateString("pt-BR")})}catch{setError("Não foi possível salvar a consignação. Tente novamente.")}finally{lock.current=false;setSaving(false)}}}><label className="location-field">Local parceiro<select value={placeId} onChange={event=>setPlaceId(event.target.value)}>{places.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label><div className="consignment-form-title"><div><small>PRODUTOS DO ENVIO</small><b>{totalQuantity} peças</b></div><button type="button" className="secondary" onClick={()=>setRows(old=>[...old,{productId:first?.id||"",quantity:1,unitPrice:first?.salePrice||0}])}>＋ Adicionar produto</button></div><div className="consignment-form-rows">{rows.map((row,index)=><div className="consignment-form-row" key={index}><label>Produto<select value={row.productId} onChange={event=>{const product=products.find(item=>item.id===event.target.value);change(index,{productId:event.target.value,unitPrice:product?.salePrice||0})}}>{products.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Qtd.<input type="number" min="1" value={row.quantity} onChange={event=>change(index,{quantity:Number(event.target.value)})}/></label><label>Valor unitário<input type="number" min="0" step="0.01" value={row.unitPrice} onChange={event=>change(index,{unitPrice:Number(event.target.value)})}/></label><div><small>Subtotal</small><b>{money(row.quantity*row.unitPrice)}</b></div>{rows.length>1&&<button type="button" className="remove-row" onClick={()=>setRows(old=>old.filter((_,rowIndex)=>rowIndex!==index))}>×</button>}</div>)}</div>{error&&<p className="login-error" role="alert">{error}</p>}<footer className="consignment-form-footer"><div><small>VALOR TOTAL CONSIGNADO</small><strong>{money(totalValue)}</strong></div><button className="primary" type="submit" disabled={!products.length||saving}>{saving?"Salvando…":"Salvar consignação"}</button></footer></form>
}
function QuoteForm({onSave}:{onSave:(d:Record<string,string|number>)=>void}){return <FormShell onSubmit={f=>onSave({customer:String(f.get("customer")),description:String(f.get("description")),total:Number(f.get("total")),status:"Aguardando",date:new Date().toLocaleDateString("pt-BR")})}><Input label="Cliente" name="customer"/><Input label="Valor total" name="total" type="number"/><label className="full">Descrição do pedido<textarea name="description" required rows={3}/></label></FormShell>}
