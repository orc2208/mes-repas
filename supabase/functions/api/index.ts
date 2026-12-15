// Fonction serveur « api » de Mes repas : assistant Claude, Strava (OAuth + synchro) et réception Apple Santé (raccourci iPhone)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { assistant } from "./assistant.ts";
const URL_ = Deno.env.get("SUPABASE_URL")!, SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SCID = Deno.env.get("STRAVA_CLIENT_ID") ?? "", SSEC = Deno.env.get("STRAVA_CLIENT_SECRET") ?? "";
const APP = Deno.env.get("APP_URL") ?? "https://orc2208.github.io/mes-repas/";
const admin = createClient(URL_, SRK, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cle", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "content-type": "application/json" } });
const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("");
const rand = (n = 32) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
async function userOf(req: Request) {
  const t = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const { data } = await admin.auth.getUser(t); return data.user?.id ?? null;
}
async function put(owner: string, coll: string, id: string, data: unknown) {
  const { error } = await admin.from("docs").upsert({ owner, coll, id, data, updated_at: new Date().toISOString() });
  if (error) throw error;
}
async function secrets(owner: string) { const { data } = await admin.from("secrets").select("*").eq("owner", owner).maybeSingle(); return data ?? { owner }; }
async function saveSecrets(row: Record<string, unknown>) { await admin.from("secrets").upsert({ ...row, updated_at: new Date().toISOString() }); }

async function stravaToken(owner: string) {
  const s = await secrets(owner); let st = s.strava; if (!st) return null;
  if (st.expires_at * 1000 < Date.now() + 60000) {
    const r = await fetch("https://www.strava.com/oauth/token", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_id: SCID, client_secret: SSEC, grant_type: "refresh_token", refresh_token: st.refresh_token }) });
    if (!r.ok) return null; const j = await r.json(); st = { ...st, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at };
    await saveSecrets({ owner, strava: st });
  }
  return st.access_token as string;
}
async function stravaSync(owner: string) {
  const tok = await stravaToken(owner); if (!tok) return { ok: false, raison: "Strava non connecté" };
  const after = Math.floor(Date.now() / 1000) - 30 * 86400;
  const r = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100`, { headers: { authorization: `Bearer ${tok}` } });
  if (!r.ok) return { ok: false, raison: "Strava a refusé (" + r.status + ")" };
  const acts = (await r.json()).map((a: any) => ({ src: "strava", id: a.id, d: a.start_date_local.slice(0, 10), t: a.name, type: a.sport_type ?? a.type,
    min: Math.round(a.moving_time / 60), km: Math.round((a.distance ?? 0) / 100) / 10, kcal: Math.round(a.kilojoules ? a.kilojoules / 4.184 / 0.24 : a.calories ?? 0) || null }));
  await put(owner, "sport", "strava", { maj: new Date().toISOString(), activites: acts });
  return { ok: true, n: acts.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url); const route = u.pathname.split("/").pop();
  try {
    if (route === "assistant" && req.method === "POST") { // question posée à l'assistant depuis l'appli
      const owner = await userOf(req); if (!owner) return json({ erreur: "non connecté" }, 401);
      const b = await req.json().catch(() => ({})); const q = String(b.question ?? "").trim().slice(0, 4000);
      if (!q) return json({ erreur: "question vide" }, 400);
      return json(await assistant(admin, owner, q));
    }
    if (route === "assistant-cle" && req.method === "POST") { // enregistre la clé Anthropic (jamais renvoyée à l'appli)
      const owner = await userOf(req); if (!owner) return json({ erreur: "non connecté" }, 401);
      const b = await req.json().catch(() => ({})); const cle = String(b.cle ?? "").trim();
      if (!/^sk-ant-[A-Za-z0-9_\-]{20,}$/.test(cle)) return json({ erreur: "Ce n'est pas une clé Anthropic (elle commence par sk-ant-)." }, 400);
      const t = await fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": cle, "anthropic-version": "2023-06-01" } });
      if (!t.ok) return json({ erreur: "Anthropic refuse cette clé (" + t.status + ")." }, 400);
      await saveSecrets({ ...(await secrets(owner)), owner, anthropic_key: cle });
      return json({ ok: true });
    }
    if (route === "assistant-etat") { // l'appli sait seulement si une clé existe
      const owner = await userOf(req); if (!owner) return json({ erreur: "non connecté" }, 401);
      const s = await secrets(owner); return json({ cle: !!(Deno.env.get("ANTHROPIC_API_KEY") || s.anthropic_key) });
    }
    if (route === "strava-start") { // l'appli demande l'URL de connexion Strava
      const owner = await userOf(req); if (!owner) return json({ erreur: "non connecté" }, 401);
      if (!SCID) return json({ erreur: "Strava pas encore configuré" }, 500);
      const state = rand(16); await saveSecrets({ ...(await secrets(owner)), owner, oauth_state: state });
      const cb = `${URL_}/functions/v1/api/strava-callback`;
      return json({ url: `https://www.strava.com/oauth/authorize?client_id=${SCID}&response_type=code&approval_prompt=auto&scope=activity:read_all&redirect_uri=${encodeURIComponent(cb)}&state=${state}` });
    }
    if (route === "strava-callback") { // retour de Strava après autorisation
      const state = u.searchParams.get("state") ?? "", code = u.searchParams.get("code");
      const { data: row } = await admin.from("secrets").select("*").eq("oauth_state", state).maybeSingle();
      if (!row || !code || state.length < 16) return Response.redirect(APP + "#strava=erreur", 302);
      const r = await fetch("https://www.strava.com/oauth/token", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_id: SCID, client_secret: SSEC, code, grant_type: "authorization_code" }) });
      if (!r.ok) return Response.redirect(APP + "#strava=erreur", 302);
      const j = await r.json();
      await saveSecrets({ owner: row.owner, oauth_state: null, strava: { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, athlete: j.athlete?.id } });
      await stravaSync(row.owner);
      return Response.redirect(APP + "#strava=ok", 302);
    }
    if (route === "strava-sync") { const owner = await userOf(req); if (!owner) return json({ erreur: "non connecté" }, 401); return json(await stravaSync(owner)); }
    if (route === "sante-cle") { // génère la clé personnelle du raccourci iPhone (affichée une seule fois)
      const owner = await userOf(req); if (!owner) return json({ erreur: "non connecté" }, 401);
      const cle = rand(24); await saveSecrets({ ...(await secrets(owner)), owner, sante_key_hash: await sha(cle) });
      return json({ cle, url: `${URL_}/functions/v1/api/sante` });
    }
    if (route === "sante" && req.method === "POST") { // envoi quotidien du raccourci Apple Santé
      // La clé est acceptée dans l'en-tête x-cle, dans le corps JSON (champ "cle") car les raccourcis varient.
      const b = await req.json().catch(() => ({}));
      const cle = String(req.headers.get("x-cle") ?? b.cle ?? "").trim();
      if (cle.length < 40) return json({ erreur: "clé manquante" }, 401);
      const { data: row } = await admin.from("secrets").select("owner").eq("sante_key_hash", await sha(cle)).maybeSingle();
      if (!row) return json({ erreur: "clé invalide" }, 401);
 // Les raccourcis envoient parfois « 1 234,5 kcal », une liste de valeurs (une par échantillon) ou du texte sur plusieurs lignes : on additionne.
      const vals = (x: unknown): number[] => (Array.isArray(x) ? x : String(x ?? "").split(/\n/)).map(v => parseFloat(String(v).replace(/[\s\u00a0\u202f]/g, "").replace(",", "."))).filter(n => isFinite(n));
      const num = (x: unknown) => { const v = vals(x); return v.length ? Math.round(v.reduce((a, b) => a + b, 0)) : null; };
      const last = (x: unknown) => { const v = vals(x); return v.length ? Math.round(v[v.length - 1] * 10) / 10 : null; };
      const d = /^\d{4}-\d{2}-\d{2}$/.test(b.date ?? "") ? b.date : new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
      await put(row.owner, "sante", d, { d, kcal_actives: num(b.kcal_actives), kcal_repos: num(b.kcal_repos), pas: num(b.pas), entrainements: String(b.entrainements ?? "").slice(0, 2000), poids: last(b.poids), recu: new Date().toISOString() });
      const kg = last(b.poids);
      if (kg && kg > 30 && kg < 250) { // ajoute la pesée à la courbe de poids
        const { data: ps } = await admin.from("docs").select("data").eq("owner", row.owner).eq("coll", "poids").eq("id", "serie").maybeSingle();
        const liste = ((ps?.data?.liste ?? []) as { d: string; kg: number }[]).filter(x => x.d !== d);
        liste.push({ d, kg }); liste.sort((a, b) => a.d < b.d ? -1 : 1);
        await put(row.owner, "poids", "serie", { liste });
      }
      return json({ ok: true, date: d, kcal_actives: num(b.kcal_actives), pas: num(b.pas), poids: kg });
    }
    return json({ erreur: "route inconnue" }, 404);
  } catch (e) { return json({ erreur: String(e) }, 500); }
});
