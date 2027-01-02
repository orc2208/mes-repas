// Fonction « rappels » de Cap : envoie les notifications au téléphone, même appli fermée.
// Appelée toutes les 5 minutes par pg_cron (clé x-cron) ; « cle » et « test » sont appelées par l'appli connectée.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { chiffrer, dus, heureParis, jeton, type Etat } from "./logique.ts";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST,OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "content-type": "application/json" } });
// Seuls les vrais services de notification des navigateurs sont acceptés
const HOTES = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
async function secret(id: string) { const { data, error } = await admin.from("app_secrets").select("v").eq("id", id).maybeSingle(); if (error) throw error; return data?.v ?? null; }
async function vapid() {
  let v = await secret("vapid"); if (v) return v;
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  v = { jwk: await crypto.subtle.exportKey("jwk", k.privateKey), pub: btoa(String.fromCharCode(...pub)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") };
  await admin.from("app_secrets").insert({ id: "vapid", v }); return await secret("vapid");
}
async function envoyer(owner: string, n: { t: string; x: string; u?: string; tag?: string }) {
  const { data: abos, error } = await admin.from("docs").select("id,data").eq("owner", owner).eq("coll", "push"); if (error) throw error;
  const v = await vapid(); let ok = 0;
  for (const a of abos ?? []) {
    try {
      const u = new URL(a.data.endpoint); if (u.protocol !== "https:" || !HOTES.test(u.hostname)) continue;
      const corps = await chiffrer(JSON.stringify(n), a.data.keys.p256dh, a.data.keys.auth);
      const r = await fetch(u, { method: "POST", body: corps, headers: { authorization: `vapid t=${await jeton(u.origin, v.jwk)}, k=${v.pub}`, "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "3600", urgency: "high" } });
      if (r.ok) ok++; else { console.error("envoi refusé", u.hostname, r.status, (await r.text()).slice(0, 200)); if (r.status === 404 || r.status === 410) await admin.from("docs").delete().eq("owner", owner).eq("coll", "push").eq("id", a.id); }
    } catch (e) { console.error("envoi", String(e)); }
  }
  return ok;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  try {
    const route = new URL(req.url).pathname.split("/").pop();
    if (route === "cle" || route === "test") {
      const { data } = await admin.auth.getUser((req.headers.get("authorization") ?? "").replace(/^Bearer /, "")); const o = data.user?.id; if (!o) return json({ erreur: "non connecté" }, 401);
      if (route === "cle") return json({ cle: (await vapid()).pub });
      return json({ envoyes: await envoyer(o, { t: "Ça marche", x: "Cap peut maintenant te guider, même quand l'appli est fermée.", tag: "test" }) });
    }
    if (route !== "tour") return json({ erreur: "route inconnue" }, 404);
    const c = await secret("cron"); if (!c?.s || req.headers.get("x-cron") !== c.s) return json({ erreur: "refusé" }, 401);
    const { data: ps, error } = await admin.from("docs").select("owner").eq("coll", "push"); if (error) throw error;
    const t = heureParis(new Date()); let n = 0;
    for (const owner of new Set((ps ?? []).map(p => p.owner as string))) {
      const { data: docs, error: e2 } = await admin.from("docs").select("coll,id,data").eq("owner", owner).or(`coll.in.(rdv,notes,cap,menu,inventaire,sante),and(coll.eq.jour,id.eq.${t.jour}),and(coll.eq.envois,id.eq.${t.jour}),and(coll.eq.envois,id.eq.${t.jour.slice(0, 7)}),and(coll.eq.budget,id.eq.${t.jour.slice(0, 7)})`); if (e2) throw e2;
      const e: Etat = { docs: docs ?? [], ...t };
      const faits = e.docs.find(d => d.coll === "envois" && d.id === t.jour)?.data ?? {}, mois = e.docs.find(d => d.coll === "envois" && d.id === t.jour.slice(0, 7))?.data ?? {};
      for (const r of dus(e)) {
        const garde = r.mois ? mois : faits; if (garde[r.cle]) continue;
        // Noté avant l'envoi : mieux vaut un rappel perdu que dix fois le même
        garde[r.cle] = 1; const { error: e3 } = await admin.from("docs").upsert({ owner, coll: "envois", id: r.mois ? t.jour.slice(0, 7) : t.jour, data: garde, updated_at: new Date().toISOString() }); if (e3) throw e3;
        n += await envoyer(owner, { t: r.t, x: r.x, u: r.u, tag: r.cle });
      }
    }
    return json({ ok: true, envoyes: n });
  } catch (e) { console.error(e); return json({ erreur: "erreur serveur" }, 500); }
});
