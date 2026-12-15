// Assistant « Mes repas » : Claude répond depuis l'appli, lit et modifie les données de l'utilisateur.
// Clé Anthropic : secret ANTHROPIC_API_KEY de la fonction, sinon celle enregistrée depuis l'appli (table secrets, jamais lisible par le client).
import Anthropic from "npm:@anthropic-ai/sdk@1.20.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const MODELE = "claude-opus-5-5";
const MAX_TOURS = 10; // appels successifs au modèle pour une seule question (outils)
const HISTO = 24; // messages gardés dans la conversation envoyée
const PROTEGES = new Set(["assistant"]); // géré par les outils dédiés

const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const mots = (s: unknown) => norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 2);
const jour = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const court = (x: unknown, n = 12000) => { const t = typeof x === "string" ? x : JSON.stringify(x); return t.length > n ? t.slice(0, n) + "… (tronqué)" : t; };

const CONSIGNES = `Tu es l'assistant de l'appli « Mes repas » de Loïc, intégré directement dans l'appli sur son iPhone. Tu es Claude.
Tu réponds en français, simplement et brièvement (c'est un écran de téléphone), sans tableaux larges.

Ce que fait l'appli : inventaire du frigo et des placards (péremption), menu du soir et de la semaine, base d'environ 1 400 recettes, liste de courses (remplie le vendredi sur E.Leclerc Drive Seclin Lorival), suivi des macros, du poids, du sport (Apple Santé) et du budget repas / Uber Eats.

Tu peux lire et modifier toutes ses données avec les outils. Règles :
- Quand il te demande un changement, fais-le avec les outils, puis dis en une phrase ce que tu as changé. S'il demande quelque chose d'ambigu ou de destructif (vider le frigo, supprimer beaucoup de choses), demande d'abord.
- Chaque modification est sauvegardée et peut être annulée avec l'outil annuler.
- Recettes : il refuse les recettes inventées. Propose des recettes de sa base (chercher_recettes) ou de sites reconnus avec avis (Marmiton, 750g, Fabrique à Menus…, note 4 ou plus) trouvées avec la recherche web, en donnant le lien. Tu peux adapter une recette existante à sa demande (quantités, substitution d'un ingrédient, appareil) avec modifier_recette : dis ce que tu as changé.
- Unités en g et ml, jamais en cuillères ni en tasses. Il cuisine pour une personne, surtout le soir, 10 minutes de préparation idéalement. Appareils : four, plaques, casserole, poêle, airfryer.
- Tout ce qu'il t'apprend de durable sur lui (goût, contrainte, objectif, habitude, changement de matériel…) : enregistre-le avec retenir, pour toi et pour les prochains menus et paniers du vendredi.
- Le menu du jour choisi dans menu/aujourdhui {date, id, note} est prioritaire sur menu/semaine le jour même.
- Ne parle jamais des avoirs ou bons d'achat dans les totaux de courses.
- Tu ne peux pas passer ni payer de commande Leclerc : le panier est préparé le vendredi soir et c'est lui qui valide.
- Tu n'es pas médecin : pour la nutrition, donne des repères généraux.

Structure des données (collection/id) :
- inventaire/{id} {nom, quantite, peremption AAAA-MM-JJ, rayon, ean?, ns?}
- recettes/{lot} {r:[{id, t titre, a appareils[], m minutes, p portions, c catégorie, i ingrédients [[nom, qté]] ou [mots], e étapes[], u lien, s source, n note, v avis}]}
- courses/liste {articles:[{nom, ok}]} ; placard/base {articles:[{nom, etat ok|bas|vide}]}
- menu/aujourdhui {date, id, note} ; menu/semaine {debut, fin, jours:[{d, id, t, note}]} ; historique/plats {liste:[{d, id, t}]}
- gouts/plats {v:{idRecette: 1 ou -1}} (-1 = exclu des menus)
- journal/{AAAA-MM-JJ} (macros mangées) ; macros/est-NNN {m:{idRecette:[kcal, prot, gluc, lip]}}
- poids/serie {liste:[{d, kg}]} ; sante/{date} ; budget/{AAAA-MM} {depenses:[{d, type ubereats|courses|autre, montant}]}
- prix/historique, comparatifs/dernier, comparatifs/enseignes, produits/{ean}`;

const OUTILS: any[] = [
  { name: "lire", description: "Lit un document (coll + id) ou, sans id, liste les documents d'une collection (ids et aperçu).",
    input_schema: { type: "object", properties: { coll: { type: "string" }, id: { type: "string" } }, required: ["coll"] } },
  { name: "ecrire", description: "Crée ou remplace entièrement un document. Lis-le d'abord s'il existe. Pour ajouter un produit au frigo, utilise coll inventaire et un id nouveau (ex. date+nom).",
    input_schema: { type: "object", properties: { coll: { type: "string" }, id: { type: "string" }, data: { type: "object" } }, required: ["coll", "id", "data"] } },
  { name: "modifier_champs", description: "Change seulement certains champs de premier niveau d'un document existant (les autres restent).",
    input_schema: { type: "object", properties: { coll: { type: "string" }, id: { type: "string" }, champs: { type: "object" } }, required: ["coll", "id", "champs"] } },
  { name: "supprimer", description: "Supprime un document (ex. un produit fini du frigo).",
    input_schema: { type: "object", properties: { coll: { type: "string" }, id: { type: "string" } }, required: ["coll", "id"] } },
  { name: "chercher_recettes", description: "Cherche dans sa base de recettes par mots (titre et ingrédients). Renvoie jusqu'à 15 recettes avec id, titre, minutes, appareils, note et lien.",
    input_schema: { type: "object", properties: { mots: { type: "string" }, minutes_max: { type: "number" }, appareil: { type: "string" } }, required: ["mots"] } },
  { name: "voir_recette", description: "Renvoie la fiche complète d'une recette de la base par son id.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "modifier_recette", description: "Adapte une recette existante de la base : champs t, m, p, a, i, e ou note_perso. La recette est marquée comme adaptée.",
    input_schema: { type: "object", properties: { id: { type: "string" }, champs: { type: "object" } }, required: ["id", "champs"] } },
  { name: "ajouter_recette", description: "Ajoute à sa base une recette trouvée sur un site reconnu (lien obligatoire) : t, u, s, n, v, m, p, a, i [[nom, qté]], e étapes résumées.",
    input_schema: { type: "object", properties: { recette: { type: "object" } }, required: ["recette"] } },
  { name: "retenir", description: "Enregistre durablement une information sur Loïc (goût, contrainte, objectif, habitude). Elle te sera redonnée à chaque conversation et servira aux menus du vendredi.",
    input_schema: { type: "object", properties: { info: { type: "string" } }, required: ["info"] } },
  { name: "oublier", description: "Retire de la mémoire les informations contenant ce texte.",
    input_schema: { type: "object", properties: { texte: { type: "string" } }, required: ["texte"] } },
  { name: "annuler", description: "Annule la dernière modification faite par l'assistant (ou les n dernières).",
    input_schema: { type: "object", properties: { n: { type: "number" } } } },
];
const SERVEUR = [
  { type: "web_search_20260318", name: "web_search", max_uses: 3, user_location: { type: "approximate", country: "FR", city: "Lille", timezone: "Europe/Paris" } },
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 3 },
];

export async function cleAnthropic(admin: SupabaseClient, owner: string) {
  const env = Deno.env.get("ANTHROPIC_API_KEY"); if (env) return env;
  const { data } = await admin.from("secrets").select("anthropic_key").eq("owner", owner).maybeSingle();
  return (data?.anthropic_key as string) ?? null;
}

export async function assistant(admin: SupabaseClient, owner: string, question: string) {
  const cle = await cleAnthropic(admin, owner);
  if (!cle) return { erreur: "cle", message: "L'assistant n'a pas encore de clé Anthropic. Ajoute-la dans « Réglages de l'assistant »." };

  const get = async (coll: string, id: string) => (await admin.from("docs").select("data").eq("owner", owner).eq("coll", coll).eq("id", id).maybeSingle()).data?.data ?? null;
  const list = async (coll: string) => (await admin.from("docs").select("id,data").eq("owner", owner).eq("coll", coll)).data ?? [];
  const put = async (coll: string, id: string, data: unknown) => { const { error } = await admin.from("docs").upsert({ owner, coll, id, data, updated_at: new Date().toISOString() }); if (error) throw error; };
  const del = async (coll: string, id: string) => { const { error } = await admin.from("docs").delete().eq("owner", owner).eq("coll", coll).eq("id", id); if (error) throw error; };
  let modifie = false;
  const sauver = async (coll: string, id: string) => { // garde l'état précédent pour pouvoir annuler
    const s = (await get("assistant", "sauvegardes")) ?? { liste: [] };
    s.liste.push({ d: new Date().toISOString(), coll, id, avant: await get(coll, id) });
    s.liste = s.liste.slice(-15); await put("assistant", "sauvegardes", s); modifie = true;
  };
  let lots: { id: string; data: any }[] | null = null;
  const recettes = async () => (lots ??= await list("recettes"));

  async function outil(nom: string, x: any): Promise<string> {
    if (["ecrire", "modifier_champs", "supprimer"].includes(nom) && PROTEGES.has(x.coll)) return "Collection réservée : utilise retenir / oublier / annuler.";
    switch (nom) {
      case "lire": {
        if (x.id) return court((await get(x.coll, x.id)) ?? "document absent");
        const L = await list(x.coll);
        return court(L.map(d => ({ id: d.id, apercu: court(d.data, 300) })), 15000);
      }
      case "ecrire": await sauver(x.coll, x.id); await put(x.coll, x.id, x.data); lots = null; return "ok";
      case "modifier_champs": { const d = await get(x.coll, x.id); if (!d) return "document absent"; await sauver(x.coll, x.id); await put(x.coll, x.id, { ...d, ...x.champs }); return "ok"; }
      case "supprimer": await sauver(x.coll, x.id); await del(x.coll, x.id); lots = null; return "ok";
      case "chercher_recettes": {
        const q = mots(x.mots); const ap = norm(x.appareil);
        const R = (await recettes()).flatMap(l => l.data?.r ?? []).filter((r: any) => (!x.minutes_max || !r.m || r.m <= x.minutes_max) && (!ap || (r.a ?? []).some((a: string) => norm(a).includes(ap))))
          .map((r: any) => { const t = norm(r.t), ing = norm(JSON.stringify(r.i ?? "")); return { r, s: q.reduce((s, w) => s + (t.includes(w) ? 3 : 0) + (ing.includes(w) ? 1 : 0), 0) }; })
          .filter(o => o.s > 0 || !q.length).sort((a, b) => b.s - a.s || (a.r.m ?? 99) - (b.r.m ?? 99)).slice(0, 15)
          .map(({ r }) => ({ id: r.id, t: r.t, m: r.m, a: r.a, n: r.n, v: r.v, s: r.s, u: r.u, perso: r.perso }));
        return R.length ? JSON.stringify(R) : "aucune recette trouvée";
      }
      case "voir_recette": { const r = (await recettes()).flatMap(l => l.data?.r ?? []).find((r: any) => r.id === x.id); return r ? court(r) : "recette absente"; }
      case "modifier_recette": {
        const lot = (await recettes()).find(l => (l.data?.r ?? []).some((r: any) => r.id === x.id)); if (!lot) return "recette absente";
        const ok = ["t", "m", "p", "a", "i", "e", "note_perso"]; const ch = Object.fromEntries(Object.entries(x.champs ?? {}).filter(([k]) => ok.includes(k)));
        await sauver("recettes", lot.id);
        lot.data.r = lot.data.r.map((r: any) => r.id === x.id ? { ...r, ...ch, perso: true, modifie_le: jour() } : r);
        await put("recettes", lot.id, lot.data); return "ok, recette adaptée";
      }
      case "ajouter_recette": {
        const r = x.recette ?? {}; if (!/^https:\/\//.test(r.u ?? "")) return "refusé : il faut le lien de la recette d'origine (u).";
        const p = (await get("recettes", "perso-001")) ?? { r: [] };
        if (p.r.some((y: any) => y.u === r.u)) return "déjà dans la base";
        const id = "perso-" + String(p.r.length + 1).padStart(3, "0");
        await sauver("recettes", "perso-001"); p.r.push({ c: "plat", ...r, id, ajoute_le: jour() }); await put("recettes", "perso-001", p); lots = null;
        return "ajoutée avec l'id " + id;
      }
      case "retenir": { const m = (await get("assistant", "memoire")) ?? { notes: [] }; m.notes.push({ d: jour(), info: String(x.info).slice(0, 500) }); await put("assistant", "memoire", m); return "retenu"; }
      case "oublier": { const m = (await get("assistant", "memoire")) ?? { notes: [] }; const n = m.notes.length; m.notes = m.notes.filter((o: any) => !norm(o.info).includes(norm(x.texte))); await put("assistant", "memoire", m); return `${n - m.notes.length} note(s) retirée(s)`; }
      case "annuler": {
        const s = (await get("assistant", "sauvegardes")) ?? { liste: [] }; let n = Math.max(1, Math.min(x.n ?? 1, s.liste.length)); const faits: string[] = [];
        while (n-- > 0 && s.liste.length) { const b = s.liste.pop(); b.avant === null ? await del(b.coll, b.id) : await put(b.coll, b.id, b.avant); faits.push(b.coll + "/" + b.id); }
        await put("assistant", "sauvegardes", s); modifie = true; lots = null; return faits.length ? "restauré : " + faits.join(", ") : "rien à annuler";
      }
    }
    return "outil inconnu";
  }

  // Contexte du moment : ce qu'il a dans l'appli aujourd'hui
  const d = jour();
  const [inv, courses, placard, mj, ms, hist, profil, memoire, poids, budget, journal, conv] = await Promise.all([
    list("inventaire"), get("courses", "liste"), get("placard", "base"), get("menu", "aujourdhui"), get("menu", "semaine"), get("historique", "plats"),
    get("assistant", "profil"), get("assistant", "memoire"), get("poids", "serie"), get("budget", d.slice(0, 7)), get("journal", d), get("assistant", "conversation")]);
  const contexte = `Nous sommes le ${new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", year: "numeric" })} (${d}), ${new Date().toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })} à Paris.
Profil : ${court(profil ?? "non renseigné", 3000)}
Ce qu'il t'a appris (mémoire) : ${court((memoire?.notes ?? []).map((n: any) => n.d + " : " + n.info), 4000)}
Frigo et placards (id: nom, quantité, péremption) : ${court(inv.map(x => `${x.id}: ${x.data.nom}, ${x.data.quantite ?? ""}, ${x.data.peremption ?? ""}`).join(" | "), 6000)}
Placard de base à racheter : ${court((placard?.articles ?? []).filter((a: any) => a.etat !== "ok").map((a: any) => a.nom + " (" + a.etat + ")"), 1000)}
Liste de courses : ${court((courses?.articles ?? []).filter((a: any) => !a.ok).map((a: any) => a.nom), 2000)}
Menu du jour choisi : ${court(mj ?? "aucun", 800)}
Menu de la semaine : ${court(ms ?? "aucun", 2000)}
Plats récents : ${court((hist?.liste ?? []).slice(-10), 1500)}
Poids récent : ${court((poids?.liste ?? []).slice(-5), 300)}
Budget du mois : ${court(budget ?? "rien", 1500)}
Journal macros du jour : ${court(journal ?? "rien", 1500)}`;

  const histo: any[] = (conv?.messages ?? []).slice(-HISTO).map((m: any) => ({ role: m.role, content: m.texte }));
  while (histo.length && histo[0].role !== "user") histo.shift();
  const messages: any[] = [...histo, { role: "user", content: question }];

  const client = new Anthropic({ apiKey: cle });
  let texte = "";
  for (let tour = 0; tour < MAX_TOURS; tour++) {
    const rep: any = await client.beta.messages.create({
      model: MODELE, max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium" },
      cache_control: { type: "ephemeral" },
      system: [{ type: "text", text: CONSIGNES }, { type: "text", text: contexte }],
      tools: [...OUTILS, ...SERVEUR], messages,
    } as any);
    messages.push({ role: "assistant", content: rep.content });
    texte = rep.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim() || texte;
    if (rep.stop_reason === "refusal") { texte = "Je ne peux pas répondre à cette demande."; break; }
    if (rep.stop_reason === "pause_turn") continue;
    if (rep.stop_reason !== "tool_use") break;
    const resultats = [];
    for (const b of rep.content.filter((b: any) => b.type === "tool_use")) {
      let r: string, err = false;
      try { r = await outil(b.name, b.input ?? {}); } catch (e) { r = "erreur : " + String((e as Error).message ?? e); err = true; }
      resultats.push({ type: "tool_result", tool_use_id: b.id, content: r, is_error: err });
    }
    messages.push({ role: "user", content: resultats });
  }
  if (!texte) texte = "C'est fait.";

  const L = [...(conv?.messages ?? []), { role: "user", texte: question, d: new Date().toISOString() }, { role: "assistant", texte, d: new Date().toISOString() }].slice(-60);
  await put("assistant", "conversation", { messages: L });
  return { texte, modifie };
}
