// Comprendre « c'est fait » : « j'ai acheté du jus », « j'ai récupéré le camion »… -> courses, placard, frigo et tâches, toujours validés par toi.
const Compris=(()=>{
const{C,X,FO,sv,ouvre,ferme,maj,nid,comprends}=window._cap;
const VIDE=new Set('les des une aux pour avec dans sur par que qui mon mes ton tes son ses notre nos cette ces tout toute bien deja enfin juste faire fait finir fini voir aller mettre mis prendre pris avoir etre plus deux trois quatre cinq bouteille bouteilles paquet paquets boite boites pack packs sac sacs pot pots kilo kilos litre litres petit petite grand grande fameuse fameux'.split(' '));
const mots=s=>[...new Set(SANS(s).split(/[^a-z0-9]+/).filter(w=>w.length>2&&!VIDE.has(w)).map(w=>w.replace(/[sx]$/,'').slice(0,5)))];
const commun=(a,b)=>{const B=new Set(mots(b));return mots(a).filter(w=>B.has(w)).length};
const NB={un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,huit:8,dix:10,douze:12};
// Une tâche correspond si assez de mots importants sont communs
function tache(t){let m=null;for(const n of C.notes.filter(n=>!n.ok&&n.k!=='idee')){const c=commun(t,n.t),r=c/Math.max(1,Math.min(mots(n.t).length,mots(t).length));if((c>=2||c===1&&r>=.5)&&(!m||c+r>m.s))m={n,s:c+r,sur:c>=2}}return m}
function article(s){let q='';s=s.trim().replace(/^(?:aussi|encore|également|enfin|donc|et|bah|ben)\s+/i,'');const m=s.match(/^(\d+(?:[.,]\d+)?|un|une|deux|trois|quatre|cinq|six|huit|dix|douze)\s*((?:bouteilles?|paquets?|bo[iî]tes?|packs?|sacs?|pots?|sachets?|barquettes?|kilos?|kg|g|litres?|l|cl)(?![a-zà-ÿ]))?\s*/i);if(m){const n=NB[m[1].toLowerCase()]||m[1];q=String(n)+(m[2]?' '+m[2].toLowerCase():'');s=s.slice(m[0].length)}
 s=s.replace(/^(?:(?:de )?l'|d'|(?:du|des|de la|de|les?|la|une?|mes|mon|ma)\s+)/i,'').replace(/\s+/g,' ').trim();return{nom:maj(s),q:q==='1'?'':q}}
const FIN=/\s*(?:[.;!?\n]|,?\s*(?:vu qu|parce qu|puisqu|car\s|comme ça|voilà|tant pis|même si|je vais|du coup|donc\s|ce qui|et puis|(?:et\s+)?(?:j'ai|je viens d|on a|je suis)\s?))/i;
const FAIT=/(?:^|[^a-zà-ÿ])(?:j'ai|on a|je viens (?:juste )?(?:de |d')|je suis)\s*(?:bien |déjà |enfin |juste |aussi |encore |tout )?([a-zà-ÿ]+)\s+/gi;
const ACHAT=/^(?:r?achete|pris|repris|commande|recommande|prendre|acheter|racheter|commander)r?$/,HORS=/^(besoin|envie|faim|soif|peur|mal|rendez|rdv|oublie|oublier|pas|un|une|des|du|le|la|les|mon|ma|trop|plus|l)$/;
function lire(t){const s=t.replace(/[’]/g,"'"),A=[],vus=new Set();let m;FAIT.lastIndex=0;
 while(m=FAIT.exec(s)){const v=SANS(m[1]),r=s.slice(FAIT.lastIndex),f=r.search(FIN);let o=(f<0?r:r.slice(0,f)).trim();FAIT.lastIndex=Math.max(m.index+1,FAIT.lastIndex-1);if(HORS.test(v)||!o)continue;
  if(/^(?:je viens)/i.test(m[0].trim().replace(/^[^a-zà-ÿ]+/i,''))?!/(er|ir|re|oir)$/.test(v):!/(e|i|u|is|it|ert)$/.test(v))continue;
  if(ACHAT.test(v)){let but='';const p=o.match(/\s+pour\s+((?:[a-zà-ÿ]+(?:er|ir|re))\s.+)$/i);if(p){but=p[1].trim();o=o.slice(0,p.index)}
   for(const x of o.split(/\s*,\s*|\s+et\s+|\s+plus\s+/)){const a=article(x);if(!a.nom||a.nom.split(' ').length>6||vus.has(a.nom))continue;vus.add(a.nom);A.push(...achat(a))}
   if(but){const k=tache(but);if(k)A.push({k:'fait',id:k.n.id,t:k.n.t,on:1});else{const b=maj(but.replace(/\b(ma|mon|mes) (?:fameuse|fameux|vieille|vieux) /i,'$1 '));A.push({k:'creer',t:b,on:0})}}}
  else{const k=tache(m[1]+' '+o);if(k&&!A.some(a=>a.id===k.n.id))A.push({k:'fait',id:k.n.id,t:k.n.t,on:1})}}
 return A}
const RAYON=k=>/hache|poulet|dinde|boeuf|porc|veau|agneau|canard|saucisse|poisson|saumon|crevette|moule|noble/.test(k)?'Viande / poisson':/brocoli|epinard|champi|poivron|courgette|carotte|harivert|petitpois|tomate|citron|pdt|oignon|echalote/.test(k)?'Fruits et légumes':/jambon|lardons|jaunes|creme|rape|mozza|boursin|raclette|parmesan|patepizza|patefeuil|frblanc|yaourt/.test(k)?'Frais':'Épicerie';
const MANGE=/\b(jus|eau|soda|coca|cafe|the|biere|vin|lait|yaourts?|fromage|pain|cereales?|muesli|chocolat|biscuits?|gateaux?|chips|fruits?|pommes?|bananes?|oranges?|salade|glaces?|conserves?|compotes?|beurre)\b/;
function achat(a){const R=[],i=courses.findIndex(c=>!c.ok&&(commun(a.nom,c.nom)>=Math.min(2,mots(c.nom).length)||mots(a.nom)[0]&&mots(a.nom)[0]===mots(c.nom)[0]));if(i>=0)R.push({k:'course',nom:courses[i].nom,t:a.nom,on:1});
 const k=MenuSemaine.cle(a.nom),pl=C.placard?.find(p=>mots(a.nom)[0]===mots(p.nom)[0]);if(pl)R.push({k:'placard',nom:pl.nom,t:a.nom,on:1});
 if(MANGE.test(SANS(a.nom))||k&&k!=='base'&&!pl)R.push({k:'frigo',t:a.nom,q:a.q,rayon:RAYON(k),on:1});if(!R.length)R.push({k:'vu',t:a.nom,on:1});return R}
const LIB={course:a=>[a.t,`Coché dans les courses (${a.nom})`,'i-cour'],placard:a=>[a.t,`Remis à « il y en a » dans le placard (${a.nom})`,'i-frigo'],frigo:a=>[a.t,`Ajouté à ton stock${a.q?', '+a.q:''}`,'i-frigo'],vu:a=>[a.t,'Acheté. Il n\'était pas dans tes courses.','i-cour'],fait:a=>[a.t,'Tâche terminée','c-ok'],creer:a=>[a.t,'L\'ajouter à tes tâches ?','c-ok'],acheter:a=>[a.t,'À ajouter aux courses','i-cour'],tache:a=>[a.t,a.d?'À faire '+_cap.quandJ(a.d):'À faire','c-ok'],idee:a=>[a.t,'Dans tes idées','c-ide'],rdv:a=>[a.t,a.d?'Calendrier, '+_cap.quandJ(a.d)+(a.h?' à '+a.h:''):'Calendrier, date à préciser','c-cal']};
let P=null;
function montre(){const fin=P.a.length;ouvre('J\'ai compris',P.attend?`<p>Je trie ta note avec l'IA de ton Mac, 20 secondes à une minute…</p><button type="button" style="width:100%" data-a="cnote2">Garder comme simple note</button>`:`<div class="box" style="padding-block:6px">${P.a.map((a,i)=>{const[t,s,ic]=LIB[a.k](a);return`<div class="li"><span class="pc k-${a.k==='fait'||a.k==='creer'||a.k==='tache'?'guide':a.k==='idee'?'idee':a.k==='rdv'?'rdv':'repas'}">${ICO(ic)}</span><div class="tx"><b>${esc(t)}</b><span class="muted">${esc(s)}</span></div>${a.k==='vu'?'':_cap.coche(a.on,'cbas:'+i,t+', '+s)}</div>`}).join('')}</div><p class="muted">Décoche ce qui est faux.</p><button type="button" class="pri" style="width:100%" data-a="cok">${fin>1?'Tout valider':'Valider'}</button><button type="button" style="width:100%" data-a="cnote2">Garder plutôt comme note</button>`,'compris')}
X.cbas=i=>{P.a[i].on=P.a[i].on?0:1;montre()};
const titre=t=>{if(t.length<=80)return{t:maj(t),det:''};const c=t.slice(0,62);return{t:maj(c.slice(0,Math.max(30,c.lastIndexOf(' '))))+'…',det:t}};
async function note(t,w){const n=titre(t);if(await sv('notes',{id:nid(),t:n.t,det:n.det,k:'tache',d:'',h:'',w:w?1:0,cree:new Date().toISOString()}))toast('Gardé dans ton pense-bête')}
X.cnote2=()=>{const p=P;P=null;if(!p)return;ferme();note(p.texte,p.w)};
X.cok=async()=>{const p=P;if(!p||p.attend)return;P=null;ferme();const on=p.a.filter(a=>a.on),sel=k=>on.filter(a=>a.k===k);
 try{const co=sel('course');if(co.length){const l=await semLire('courses','liste');l.articles=(l.articles||[]).map(x=>co.some(a=>a.nom===x.nom)?{...x,ok:true}:x);await db.doc('courses/liste').set(l);courses=l.articles.map(a=>({...a}));renderCourses()}
  const pl=sel('placard');if(pl.length){const l=await semLire('placard','base');if(l.articles){l.articles=l.articles.map(x=>pl.some(a=>a.nom===x.nom)?{...x,etat:'ok'}:x);await db.doc('placard/base').set(l);C.placard=l.articles}}
  for(const a of sel('frigo'))await db.collection('inventaire').add({nom:a.t,quantite:a.q||'',peremption:'',rayon:a.rayon||'Épicerie',ajoute:today(),...(a.rayon==='Épicerie'||!a.rayon?{sansDate:true}:{})});
  for(const a of sel('fait')){const n=C.notes.find(x=>x.id===a.id);if(n)await sv('notes',{...n,ok:1,okLe:today()})}
  for(const a of[...sel('creer'),...sel('tache'),...sel('idee')])await sv('notes',{id:nid(),t:a.t,k:a.k==='idee'?'idee':'tache',d:a.d||'',h:'',w:p.w?1:0,cree:new Date().toISOString()});
  for(const a of sel('rdv'))await sv('rdv',{id:nid(),t:a.t,d:a.d||today(),h:a.h||'',k:p.w?'travail':'rdv',statut:a.d?'ok':'propose',regler:a.d?'':'Jour et heure à préciser'});
  const ac=sel('acheter').map(a=>a.t);if(ac.length)addCourses(ac);toast('C\'est à jour')}catch{toast('Une partie n\'a pas été enregistrée, réessaie')}};
// Note longue et confuse : l'IA du Mac la découpe, l'appli vérifie, tu valides
async function trier(t,w){const moi=P={a:[],texte:t,w,attend:1},L=C.notes.filter(n=>!n.ok&&n.k!=='idee').slice(0,30);montre();let r=null;
 try{r=JSON.parse(await iaEnvoyer('note',[{role:'system',content:'Tu ranges une note dictée par Loïc. Découpe-la en actions courtes. Types : "achete" (il l\'a déjà acheté), "fait" (une tâche de la liste TÂCHES est terminée : donne son numéro), "acheter" (reste à acheter), "tache" (reste à faire), "idee", "rdv". texte : 2 à 7 mots, sans blabla. Garde dans texte la date si elle est dite. N\'invente rien.'},{role:'user',content:`TÂCHES :\n${L.map((n,i)=>i+1+'. '+n.t).join('\n')||'aucune'}\n\nNOTE : ${t}`}],{type:'object',properties:{actions:{type:'array',items:{type:'object',properties:{type:{type:'string',enum:['achete','fait','acheter','tache','idee','rdv']},texte:{type:'string'},numero:{type:'integer'}},required:['type','texte']}}},required:['actions']},9e4))}catch{}
 if(P!==moi)return;const A=[];for(const a of(r&&Array.isArray(r.actions)?r.actions:[]).slice(0,8)){const x=String(a.texte||'').trim().slice(0,90);if(!x)continue;if(a.type==='achete')A.push(...achat(article(x)));else if(a.type==='fait'){const n=L[a.numero-1],k=n&&commun(x,n.t)?{n}:tache(x);if(k&&!A.some(y=>y.id===k.n.id))A.push({k:'fait',id:k.n.id,t:k.n.t,on:1})}else if(a.type==='acheter')A.push({k:'acheter',t:article(x).nom,on:1});else{const c=comprends(x);A.push({k:a.type==='idee'?'idee':a.type==='rdv'?'rdv':'tache',t:c.t,d:c.d,h:c.h,on:1})}}
 if(!A.length){P=null;ferme();return note(t,w)}moi.a=A;moi.attend=0;montre()}
// Renvoie vrai si la phrase est prise en charge ici
function essaie(t,w){const a=lire(t);if(a.length){P={a,texte:t,w};montre();return true}if(t.length>110){if(iaDispo()&&!iaAttend)trier(t,w);else note(t,w);return true}return false}
return{essaie,lire}})();
