// Fonction « ia » : passe les demandes de l'appli à l'IA locale du Mac et range ses réponses.
// Le Mac n'a qu'une clé propre à cette fonction : il lit la demande en attente et écrit la réponse, rien d'autre.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("");
const lire = async (owner: string, id: string) => { const { data, error } = await admin.from("docs").select("data").eq("owner", owner).eq("coll", "ia").eq("id", id).maybeSingle(); if (error) throw error; return data?.data ?? null; };
const ecrire = async (owner: string, id: string, data: unknown) => { const { error } = await admin.from("docs").upsert({ owner, coll: "ia", id, data, updated_at: new Date().toISOString() }); if (error) throw error; };
const age = (t?: string) => t ? Date.now() - Date.parse(t) : Infinity;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  try {
    const cle = (req.headers.get("x-cle") ?? "").trim();
    if (cle.length < 40) return json({ erreur: "clé manquante" }, 401);
    const { data: row } = await admin.from("secrets").select("owner").eq("ia_key_hash", await sha(cle)).maybeSingle();
    if (!row) return json({ erreur: "clé invalide" }, 401);
    const route = new URL(req.url).pathname.split("/").pop(), now = new Date().toISOString();
    if (route === "prendre") {
      const [etat, dem, rep] = [await lire(row.owner, "etat"), await lire(row.owner, "demande"), await lire(row.owner, "reponse")];
      if (age(etat?.vu) > 120000) await ecrire(row.owner, "etat", { vu: now });
      const nouvelle = dem?.id && Array.isArray(dem.messages) && age(dem.cree) < 86400000 && (rep?.id !== dem.id || (rep.etat === "encours" && age(rep.depuis) > 600000));
      if (!nouvelle) return json({});
      await ecrire(row.owner, "reponse", { id: dem.id, etat: "encours", depuis: now });
      return json({ id: dem.id, messages: dem.messages, format: dem.format ?? null });
    }
    if (route === "repondre") {
      const b = await req.json().catch(() => ({})), dem = await lire(row.owner, "demande");
      if (!dem || b.id !== dem.id) return json({ ok: false, raison: "demande remplacée" });
      await ecrire(row.owner, "reponse", { id: dem.id, etat: b.erreur ? "erreur" : "fait", texte: String(b.texte ?? "").slice(0, 8000), fini: now });
      return json({ ok: true });
    }
    return json({ erreur: "route inconnue" }, 404);
  } catch (e) { console.error(e); return json({ erreur: "erreur serveur" }, 500); }
});
