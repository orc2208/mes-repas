// Menu de la semaine calculé par l'appli, sans IA : dates courtes d'abord, durée, goûts, variété, ce qui est déjà au frigo.
(function(root){
const norm=s=>String(s||'').toLowerCase().replace(/œ/g,'oe').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’]/g,"'");
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const date=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const plus=(s,n)=>{const d=date(s);d.setDate(d.getDate()+n);return iso(d)};
const ecart=(a,b)=>Math.round((date(b)-date(a))/864e5);
// [clé, motif, portion pour 1 personne, unité, libellé pour les courses]. L'ordre compte : le premier motif trouvé gagne.
const ING=[
 ['base',/bouillon|fond de (veau|volaille|sauce)|fumet|sauce (de )?poisson|nuoc|poudre d'(oignon|ail)|(ail|oignon) en poudre|assaisonnement|cayenne|chili|romarin|ketchup|huile|poivre|\bsel\b|farine|cassonade/,0,'',''],
 ['thon',/thon\b/,140,'g','Thon au naturel'],
 ['pates',/nouille/,100,'g','Nouilles'],
 ['boursin',/boursin|ail et fines herbes/,40,'g','Fromage ail et fines herbes'],
 ['laitcoco',/lait de coco|creme de coco/,100,'ml','Lait de coco'],
 ['lait',/^(\d+ ?(ml|cl|l) )?(de |d')?lait( (entier|demi.*|ecreme.*))?$/,0,'ml','Lait'],
 ['patepizza',/pate a pizza/,1,'','Pâte à pizza'],['patefeuil',/pate (feuilletee|brisee)/,1,'','Pâte à tarte'],
 ['curry',/pate de curry|curry|tandoori|garam|colombo/,0,'',''],
 ['hache',/(viande|boeuf|steaks?|porc)s? hache/,150,'g','Viande hachée 5 %'],
 ['jaunes',/oeufs?\b/,2,'pièce','Œufs'],
 ['poulet',/poulet|volaille/,200,'g','Blanc de poulet'],['dinde',/dinde/,200,'g','Dinde'],
 ['jambon',/jambon|prosciutto|coppa/,100,'g','Jambon'],['lardons',/lardon|lard\b|bacon|pancetta/,100,'g','Lardons'],
 ['saucisse',/saucisse|chorizo|andouillette|boudin/,150,'g',null],
 ['porc',/porc\b/,200,'g',null],['veau',/\bveau/,200,'g',null],['canard',/canard|magret/,200,'g',null],['agneau',/agneau/,200,'g',null],
 ['boeuf',/boeuf|steak|rumsteck|tournedos|entrecote|bavette|faux-filet/,200,'g','Bœuf à griller'],
 ['saumon',/saumon/,150,'g','Saumon'],
 ['crevette',/crevette|gambas/,150,'g','Crevettes'],['moule',/\bmoules?\b/,500,'g','Moules'],
 ['noble',/saint-jacques|petoncle|lotte|espadon|homard|foie gras/,150,'g',null],
 ['poisson',/poisson|pangasius|filets? de (loup|bar)|colin|cabillaud|merlu|\blieu\b|truite|maquereau/,200,'g','Filets de poisson blanc'],
 ['tofu',/tofu/,150,'g','Tofu'],
 ['riz',/\briz\b|basmati|risotto/,80,'g','Riz'],['raviole',/raviole|ravioli/,200,'g','Ravioles'],['gnocchi',/gnocchi/,250,'g','Gnocchi'],
 ['pates',/\bpates?\b(?! (de|a)\b)|spaghetti|tagliatelle|penne|coquillette|torsade|macaroni|farfalle|nouille|fusilli|crozet|lasagne/,100,'g','Pâtes'],
 ['pdt',/pommes? de terre|patates?\b(?! douce)/,250,'g','Pommes de terre'],
 ['lentcorail',/lentilles? corail/,80,'g','Lentilles corail'],['lentille',/lentille/,80,'g','Lentilles'],['poischiche',/pois chiche/,130,'g','Pois chiches'],
 ['harirouge',/haricots? rouge/,130,'g','Haricots rouges'],['harivert',/haricots? vert/,200,'g','Haricots verts'],['petitpois',/petits? pois/,150,'g','Petits pois'],
 ['brocoli',/brocoli/,200,'g','Brocolis'],['epinard',/epinard/,200,'g','Épinards'],['champi',/champignon|girolle|pleurote/,150,'g','Champignons'],
 ['poivron',/poivron/,150,'g','Poivrons'],['courgette',/courgette/,250,'g','Courgettes'],['carotte',/carotte/,150,'g','Carottes'],
 ['jardiniere',/jardiniere|macedoine/,200,'g','Jardinière de légumes'],
 ['concombre',/concombre/,0,'','Concombre'],
 ['concentre',/(concentre|puree) de tomate|tomates? concentree/,0,'',''],
 ['tomate',/tomate|marinara/,200,'g','Tomates concassées'],
 ['oignon',/oignon/,1,'pièce','Oignons'],['echalote',/echalot/,1,'pièce','Échalotes'],['ail',/\bail\b/,0,'',''],
 ['citron',/citron/,1,'pièce','Citron'],
 ['creme',/creme|semi-epaisse/,100,'ml','Crème légère'],['raclette',/raclette/,60,'g','Fromage à raclette'],
 ['rape',/emmental|gruyere|gouda|comte|fromage rape|cheddar|^fromage$/,40,'g','Fromage râpé'],
 ['parmesan',/parmesan/,20,'g','Parmesan'],['mozza',/mozzarella/,60,'g','Mozzarella'],
 ['semoule',/(?:^|[^l] )semoule|couscous/,70,'g','Semoule'],['quinoa',/quinoa/,70,'g','Quinoa'],['choufleur',/chou.?fleur/,200,'g','Chou-fleur'],['poireau',/poireau/,200,'g','Poireaux'],['asperge',/asperge/,180,'g','Asperges vertes'],
 ['base',/^(.* )?(sel|poivre|huile( .*)?|vinaigre( .*)?|moutarde( .*)?|sauce soja|soja|farine|sucre|cumin|curcuma|paprika|cannelle|gingembre|muscade|origan|thym|laurier|herbes?( .*)?|persil|ciboulette|basilic|bouillon( .*)?|epices?( .*)?|piment|maizena|fecule|beurre|miel|eau|sauce pour .*|assaisonnement .*)$/,0,'','']];
const nu=s=>s.replace(/^[\d.,/½¼¾ ]+\s*((kg|g|ml|cl|l|c\. ?a\. ?[scS]\.?|c\.a\.[sc]\.?|cuilleres? a (soupe|cafe)|gousses?|tranches?|pincees?|gros|grosses?|petite?s?)\s+)*(de |d')?/,'');
const cle=nom=>{const n=nu(norm(nom));for(const x of ING)if(x[1].test(n))return x[0];return''};
const FICHE=Object.fromEntries(ING.map(x=>[x[0],x]));
// Produits du frigo qui contiennent un mot d'ingrédient sans l'être (plat cuisiné, bouillon, sauce…)
const PREPA=/bouillon|\bkub\b|lasagnes? a|saucisses? aux|\bsauce\b|bolognaise|confit|quenelle|viandox|a la creme|jus d|papier/;
// Légumes cuisinés : bons en accompagnement, pas comme ingrédient
const COTE=/^(epinards?|haricots|petits pois|poelee|ratatouille|puree)\b.*(a la creme|cuisine|etuvee)/;
// Plats déjà prêts, proposés en dépannage
const PRET=/lasagne|saucisses? aux|quenelle|cassoulet|paella|hachis|raviolis? (a|au)|couscous|choucroute|tartiflette|pizza|gratin|parmentier|blanquette|moussaka/;
const mots=t=>norm(t).split(/[^a-z]+/).map(w=>w.replace(/[sx]$/,'')).filter(w=>w.length>2&&!['des','les','aux','une','avec','pour','frai','fraiche','rape','rapee','vert','rouge','blanc','noir','gros','petit','petite','sachet','boite'].includes(w));
const cleStock=x=>PREPA.test(norm(x.nom))||PRET.test(norm(x.nom))&&!/pate a pizza/.test(norm(x.nom))||/maison|hygi/i.test(x.rayon||'')?'':cle(x.nom);
const PROT=['hache','poulet','dinde','boeuf','porc','veau','agneau','canard','saucisse','jambon','lardons','thon','poisson','crevette','moule','noble','saumon','jaunes','tofu','lentcorail','lentille','poischiche','harirouge'];
const FORTE=new Set(['hache','poulet','dinde','boeuf','porc','veau','thon','poisson','crevette','jaunes','tofu']);
const CHER=new Set(['noble','canard','agneau','veau']);
const REFUS=new Set(['lait','concombre','saumon']);
const FRAIS_VIF=new Set(['hache','poulet','dinde','boeuf','porc','veau','agneau','canard','saucisse','poisson','crevette','moule','noble','saumon']);
const surgele=x=>/surgel|picard/.test(norm(x.nom+' '+(x.rayon||'')))||/surgel/.test(norm(x.rayon));
// Quantité en g, ml ou pièces ; null si illisible
function quantite(q){const s=norm(q).replace(/,/g,'.');let m;
 if(m=s.match(/(\d+) ?x ?(\d+(?:\.\d+)?) ?(kg|g|cl|ml|l)\b/))return +m[1]*m[2]*({kg:1000,g:1,cl:10,ml:1,l:1000})[m[3]];
 if(m=s.match(/(\d+(?:\.\d+)?) ?(kg|g|cl|ml|l)\b/))return m[1]*({kg:1000,g:1,cl:10,ml:1,l:1000})[m[2]];
 if(m=s.match(/x ?(\d+)/))return{pieces:+m[1]};
 if(m=s.match(/^(\d+)$/))return +m[1]>=30?+m[1]:{pieces:+m[1]};return null}
function portions(x,k){const f=FICHE[k],q=quantite(x.quantite);if(!f||!f[2])return 99;if(q===null)return 2;
 const enPieces=f[3]==='pièce'||f[3]==='';
 if(typeof q==='object')return enPieces?q.pieces/f[2]:q.pieces;
 return enPieces?q/100/f[2]:q/f[2]}
function preparerStock(inv,auj,estimer){return inv.map(x=>{if(/maison|hygi/i.test(x.rayon||''))return null;let k=cleStock(x),cote=false;if(COTE.test(norm(x.nom))){k=cle(x.nom);cote=true}const gel=surgele(x);let fin=/^\d{4}-\d\d-\d\d$/.test(x.peremption||'')?x.peremption:'',flou=false;
 // Frais sans date saisie : estimation prudente, signalée à l'écran
 if(!fin&&!x.sansDate&&!gel&&estimer!==false){const n=FRAIS_VIF.has(k)?2:estimer?estimer(x):null;if(n){fin=plus(x.ajoute||auj,n);flou=true}}
 return{id:x.id,nom:x.nom,k,cote,mots:k||PREPA.test(norm(x.nom))||PRET.test(norm(x.nom))?[]:mots(x.nom),fin,flou,n:k?portions(x,k):99,gel}}).filter(x=>x&&(!x.fin||x.fin>=auj))}
function profil(r){const ks=[];for(const it of r.i||[]){const nom=Array.isArray(it)?it[0]:it;ks.push({nom:String(nom),k:cle(nom)})}
 const set=new Set(ks.map(x=>x.k));const prot=PROT.find(p=>set.has(p))||'';const t=norm(r.t);
 const type=/pizza|burger|croque|sandwich|quesadilla/.test(t)?'snack':/gratin|parmentier|lasagne/.test(t)?'gratin':/salade/.test(t)?'salade':/omelette|frittata|tortilla/.test(t)?'omelette':/soupe|veloute/.test(t)?'soupe':set.has('pates')?'pates':set.has('riz')?'riz':/curry|coco|colombo|tandoori/.test(t)?'curry':'plat';
 const batch=!/pizza|burger|croque|sandwich|salade|omelette|frittata|tartare|pane|nugget|samoussa|milanaise|poele/.test(t)&&/chili|curry|saute|bolognaise|mijot|colombo|riz|butter|tandoori|jambalaya|blanquette|rougail|parmentier|lentille|emince|coco/.test(t)&&['hache','poulet','dinde','porc','saucisse','lentcorail','harirouge'].includes(prot);
 return{ks,set,prot,type,batch}}
const bruit=(id,g)=>{if(!g)return 0;let h=2166136261^g;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return((h>>>0)%1000)/1000};
// Retire du stock ce qu'un plat consomme (produit qui périme le plus tôt d'abord). Renvoie ce qui a servi et ce qui manque.
function consommer(stock,p,jour,nb){const pris=[],manque=[];const vus=new Set();
 for(const {nom,k} of p.ks){if(!k){const w=mots(propre(nom));const s=w.length&&stock.find(s=>s.mots.length&&w.every(x=>s.mots.includes(x))&&(!s.fin||s.fin>=jour));if(s)pris.push({s,n:0});else manque.push({nom,k:''});continue}if(vus.has(k))continue;vus.add(k);if(!FICHE[k][2])continue;
  let reste=nb;for(const s of stock.filter(s=>s.k===k&&!s.cote&&s.n>.01&&(!s.fin||s.fin>=jour)).sort((a,b)=>(a.fin||'9')<(b.fin||'9')?-1:1)){if(reste<=.1)break;const n=Math.min(s.n,reste);pris.push({s,n});reste-=n}
  if(reste>.34)manque.push({nom,k,n:reste})}
 return{pris,manque}}
const appliquer=pris=>pris.forEach(({s,n})=>{s.n-=n});
// Un légume et un féculent du stock quand la recette n'en a pas
const LEG=['courgette','poivron','brocoli','harivert','epinard','champi','petitpois','carotte','tomate'],FEC=['riz','pates','pdt','gnocchi','raviole','lentcorail','lentille','poischiche','harirouge'];
function accompagner(stock,p,d,nb,jours){const out=[];if(['snack','soupe','salade'].includes(p.type))return out;const dernier=(jours[jours.length-1]||{}).avec||[];
 const choix=(ks)=>{const l=stock.filter(s=>ks.includes(s.k)&&s.n>=nb&&(!s.fin||s.fin>=d)).sort((a,b)=>dernier.includes(FICHE[a.k][4].toLowerCase())-dernier.includes(FICHE[b.k][4].toLowerCase())||((a.fin||'9')<(b.fin||'9')?-1:1));if(l[0]){l[0].n-=nb;out.push(l[0])}};
 if(!LEG.some(k=>p.set.has(k)))choix(['brocoli','harivert','courgette','petitpois','carotte','epinard','jardiniere']);if(!FEC.some(k=>p.set.has(k)))choix(['riz','pates','pdt']);return out}
/* o : {recs, inv, hist, notes, macros, prevus (jours déjà au menu), aujourdhui, debut, nb, max (minutes), graine, fixes {date:id}, exclus [ids], estimer} */
function planifier(o){const notes=o.notes||{},mac=o.macros||{},max=o.max||30,nb=o.nb||7,g=o.graine||0,achats=o.achats==null?99:o.achats;
 const stock=preparerStock(o.inv||[],o.aujourdhui,o.estimer);const byId=new Map(o.recs.map(r=>[r.id,r]));const P=new Map();const prof=r=>{if(!P.has(r.id))P.set(r.id,profil(r));return P.get(r.id)};
 // Ce que les repas déjà prévus avant cette semaine vont consommer n'est plus disponible
 const avant=(o.prevus||[]).filter(j=>j.d>=o.aujourdhui&&j.d<o.debut),cuits=new Set();
 for(const j of avant){const r=byId.get(j.id);if(!r||cuits.has(j.id))continue;cuits.add(j.id);appliquer(consommer(stock,prof(r),j.d,avant.filter(x=>x.id===j.id).length).pris)}
 const recents=new Set([...(o.hist||[]).filter(h=>ecart(h.d,o.debut)<=14).map(h=>h.id),...avant.map(j=>j.id)]);
 const exclus=new Set(o.exclus||[]);
 const cand=o.recs.filter(r=>(!r.c||r.c==='plat')&&notes[r.id]!==-1&&+r.m>0&&+r.m<=max&&(r.i||[]).length>1&&!recents.has(r.id)&&!exclus.has(r.id)&&!prof(r).ks.some(x=>REFUS.has(x.k)));
 const jours=[],pris=new Set(),reste={};let sansBatch=false,plus1=0;
 for(let i=0;i<nb;i++){const d=plus(o.debut,i);if(reste[d]){jours.push(reste[d]);continue}
  // Dimanche : un plat pour trois repas (dimanche, mardi, jeudi)
  const autres=date(d).getDay()===0&&!sansBatch?[2,4].filter(n=>i+n<nb&&!(o.fixes||{})[plus(d,n)]).map(n=>plus(d,n)):[];const portionsVoulues=1+autres.length;
  const fixe=(o.fixes||{})[d]&&byId.get(o.fixes[d]);
  let best=null;for(const r of fixe?[fixe]:cand){if(!fixe&&(pris.has(r.id)||(o.fixes&&Object.values(o.fixes).includes(r.id))))continue;const p=prof(r);if(autres.length&&!p.batch&&!fixe)continue;
   const c=consommer(stock,p,d,portionsVoulues);if(!fixe&&c.manque.length>achats+plus1)continue;let s=0;const vus=new Set();
   for(const {s:x} of c.pris){if(vus.has(x.k))continue;vus.add(x.k);const n=x.fin?ecart(d,x.fin):99;s+=n<=1?9:n<=3?6:n<=7?3:PROT.includes(x.k)?2:.7}
   s-=c.manque.reduce((t,m)=>t+(PROT.includes(m.k)?2.5:1.8),0);if(!c.manque.length)s+=3;
   if(FORTE.has(p.prot))s+=3;else if(!p.prot)s-=3;if(CHER.has(p.prot))s-=6;
   const m=mac[r.id];if(m&&+m[1]>0)s+=Math.min(3,(+m[1]-20)/8);
   s+=(notes[r.id]||0)*3+((+r.n||4.3)-4.5)*2-(+r.m)/20;
   const faits=jours.filter(j=>j.portion===1);const hier=jours[jours.length-1];
   if(hier&&hier.prot===p.prot)s-=5;if(hier&&hier.type===p.type)s-=2;
   const meme=faits.filter(j=>j.prot===p.prot).length;s-=meme*3+(meme>1?6:0);s-=faits.filter(j=>j.type===p.type).length*1.5;if(p.type==='snack')s-=3;
   s+=bruit(r.id,g)*5;
   if(!best||s>best.s)best={r,p,c,s}}
  if(!best&&autres.length){i--;sansBatch=true;continue}
  // Rien de possible avec si peu d'achats : on en accepte un de plus, affiché à l'écran
  if(!best&&achats+plus1<4){i--;plus1++;sansBatch=false;continue}
  sansBatch=false;plus1=0;
  if(!best){jours.push({d,id:null,t:'',prot:'',type:'',portion:1,utilise:[],manque:[]});continue}
  const {r,p,c}=best;appliquer(c.pris);pris.add(r.id);
  const utilise=[];for(const {s:x} of c.pris)if(!utilise.some(u=>u.id===x.id))utilise.push({id:x.id,nom:x.nom,fin:x.fin,flou:x.flou});
  const avec=accompagner(stock,p,d,portionsVoulues,jours);for(const x of avec)if(!utilise.some(u=>u.id===x.id))utilise.push({id:x.id,nom:x.nom,fin:x.fin,flou:x.flou});
  const j={d,id:r.id,t:r.t,m:r.m,prot:p.prot,type:p.type,portion:1,sur:portionsVoulues,utilise,manque:c.manque,avec:avec.map(x=>FICHE[x.k][4].toLowerCase())};jours.push(j);
  autres.forEach((dd,k)=>{reste[dd]={...j,d:dd,portion:k+2,utilise:[],manque:[]}})}
 return{jours,courses:courses(jours),aSurveiller:perdus(stock,o)}}
// Liste de courses : quantités pour une personne, additionnées sur la semaine
function courses(jours){const t=new Map();for(const j of jours)for(const m of j.manque){const f=m.k&&FICHE[m.k];const lib=f&&f[4]||propre(m.nom);const id=f?m.k+(f[4]?'':norm(lib)):norm(lib);const e=t.get(id)||{lib,q:0,u:f?f[3]:'',repas:0};e.q+=f?f[2]*m.n:0;e.repas++;t.set(id,e)}
 return[...t.values()].map(e=>{const q=e.u==='pièce'||e.u===''?Math.ceil(e.q-.01):Math.ceil(e.q/50)*50;return e.q?`${e.lib} : ${q}${e.u==='pièce'||!e.u?'':' '+e.u}`:e.lib})}
const propre=s=>{const t=String(s).replace(/^[\d.,/½¼¾ ]+\s*(kg|g|ml|cl|l|c\.? ?à\.? ?[sc]\.?|gousses?|tranches?)?\s*(de |d['’])?/i,'').split(/[,(]/)[0].trim();return t.charAt(0).toUpperCase()+t.slice(1)};
// Produits frais datés qui ne seraient pas finis à temps
function perdus(stock,o){const fin=plus(o.debut,(o.nb||7)-1);return stock.filter(s=>s.fin&&!s.flou&&s.fin<=fin&&s.n>.5&&s.n<99).sort((a,b)=>a.fin<b.fin?-1:1).map(s=>({nom:s.nom,fin:s.fin}))}
// Ce qu'on a et ce qui manque pour une recette, avec la même reconnaissance que le menu
function analyser(r,inv,auj,estimer,cache){const stock=cache||preparerStock(inv,auj,estimer).map(s=>({...s}));const have=[],miss=[],used=new Map();
 for(const it of r.i||[]){const[nom,q]=Array.isArray(it)?it:[it,''];const k=cle(nom);if(k&&!FICHE[k][2]&&!REFUS.has(k)){have.push([nom,q,'st']);continue}
  const c=consommer(stock,{ks:[{nom:String(nom),k}]},auj,1);if(c.manque.length)miss.push([nom,q,'ko']);else{have.push([nom,q,'ok']);c.pris.forEach(({s})=>used.set(s.id,s))}}
 return{have,miss,used:[...used.keys()]}}
const prets=(inv,auj)=>inv.filter(x=>PRET.test(norm(x.nom))&&!/pate|sauce/.test(norm(x.nom))&&(!x.peremption||x.peremption>=auj)).sort((a,b)=>(a.peremption||'9')<(b.peremption||'9')?-1:1);
root.MenuSemaine={cle,quantite,fiche:k=>FICHE[k],planifier,analyser,preparerStock,prets,refuse:r=>(r.i||[]).some(x=>REFUS.has(cle(Array.isArray(x)?x[0]:x))),plus,iso,_test:{cle,cleStock,quantite,portions,profil,propre}};
if(typeof module!=='undefined')module.exports=root.MenuSemaine;
})(typeof window!=='undefined'?window:globalThis);
