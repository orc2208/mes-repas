// Quand et quoi rappeler (sans réseau ni base, donc testable), et chiffrement Web Push (RFC 8291, RFC 8292).
export type Doc = { coll: string; id: string; data: any };
export type Etat = { docs: Doc[]; jour: string; min: number; sem: number };
export type Rappel = { cle: string; t: string; x: string; u?: string; mois?: boolean };
const J = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
export function heureParis(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map(x => [x.type, x.value]));
  const jour = `${p.year}-${p.month}-${p.day}`; return { jour, min: +p.hour * 60 + +p.minute, sem: new Date(jour + "T12:00:00Z").getUTCDay() };
}
export const mn = (h?: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(h ?? ""); return m ? +m[1] * 60 + +m[2] : null; };
const hm = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? " " + String(m % 60).padStart(2, "0") : ""}`;
export const DEFAUT = { matin: "07:45", petit: "08:00", midi: "12:30", sport: "18:30", diner: "20:00", soir: "21:30", programme: { 1: "Pectoraux", 2: "Bras", 3: "Course à pied", 4: "Dos", 5: "Jambes et épaules" } as Record<string, string>, silence: 1, notifs: {} as Record<string, number> };
export const PLAF = [["ubereats", "Uber Eats"], ["courses", "Courses"], ["sorties", "Sorties"], ["moto", "Moto et essence"], ["autre", "Restos"], ["divers", "Divers"]];
export function dus(e: Etat): Rappel[] {
  const un = (c: string, i: string) => e.docs.find(d => d.coll === c && d.id === i)?.data, tous = (c: string) => e.docs.filter(d => d.coll === c);
  const g = { ...DEFAUT, ...(un("cap", "reglages") ?? {}) }, on = (k: string) => g.notifs?.[k] !== 0, out: Rappel[] = [];
  // Un rappel reste dû 15 minutes, pour rattraper un passage manqué
  const du = (m: number | null) => m !== null && e.min >= m && e.min < m + 15;
  const silence = (k?: string) => k === "travail" && g.silence && (e.sem === 0 || e.sem === 6 || e.min >= 1080 || e.min < 480);
  const jourDoc = un("jour", e.jour) ?? {}, fait = jourDoc.fait ?? {};
  const rdv = tous("rdv").filter(r => r.data.statut !== "annule" && (r.data.d === e.jour || (r.data.df && r.data.d <= e.jour && e.jour <= r.data.df))).sort((a, b) => (mn(a.data.h) ?? 0) - (mn(b.data.h) ?? 0));
  const notes = tous("notes").filter(n => !n.data.ok && n.data.k !== "idee" && n.data.d), sport = g.programme?.[e.sem] || "", plat = (un("menu", "semaine")?.jours ?? []).find((j: any) => j.d === e.jour)?.t;
  if (on("matin") && du(mn(g.matin))) {
    const retard = notes.filter(n => n.data.d < e.jour).length, l = [
      ...rdv.filter(r => r.data.k !== "travail").map(r => `${r.data.t}${r.data.h ? " à " + hm(mn(r.data.h)!) : ""}${r.data.statut === "propose" ? " (à confirmer)" : ""}`),
      ...notes.filter(n => n.data.d === e.jour).map(n => n.data.t), ...(sport ? [`${sport} à ${hm(mn(g.sport)!)}`] : []), ...(plat ? [`Ce soir : ${plat}`] : []), ...(retard ? [`${retard} tâche${retard > 1 ? "s" : ""} en retard`] : [])];
    out.push({ cle: "matin", t: "Ta journée", x: l.slice(0, 5).join(" · ") || "Rien de prévu. Profites-en pour avancer sur un objectif.", u: "#jour" });
  }
  if (on("rdv")) for (const r of rdv) { const m = mn(r.data.h); if (r.data.d === e.jour && m !== null && du(Math.max(0, m - 60)) && !silence(r.data.k)) out.push({ cle: "rdv-" + r.id + "-" + r.data.h, t: `${r.data.t} à ${hm(m)}`, x: [r.data.lieu, r.data.regler].filter(Boolean).join(" · ") || "C'est dans 1 heure.", u: "#calendrier" }); }
  // Dates limites : au délai choisi, puis 7, 3 et 1 jours avant
  if (on("limite") && du(540)) for (const n of notes) { const r = Math.round((Date.parse(n.data.d) - Date.parse(e.jour)) / 864e5), a = +n.data.av || 0;
    if (r > 0 && r <= a && [a, 7, 3, 1].includes(r)) out.push({ cle: `limite-${n.id}-${r}`, t: r === 1 ? "Date limite demain" : `Date limite dans ${r} jours`, x: n.data.t, u: "#jour" }); }
  // Santé muette depuis trois jours : le raccourci de l'iPhone ne passe plus
  if (on("limite") && du(750)) { const s = tous("sante").map(x => x.id).sort().pop(); if (s && Math.round((Date.parse(e.jour) - Date.parse(s)) / 864e5) === 3) out.push({ cle: "sante", t: "Santé n'envoie plus rien", x: "Rien reçu depuis 3 jours. Lance ton raccourci à la main pour vérifier.", u: "#forme" }); }
  if (on("notes")) {
    for (const n of notes) if (n.data.d === e.jour && n.data.h && du(mn(n.data.h)) && !silence(n.data.w ? "travail" : "")) out.push({ cle: "note-" + n.id + "-" + n.data.h, t: "Pense-bête", x: n.data.t, u: "#jour" });
    const l = notes.filter(n => n.data.d === e.jour && !n.data.h && !(n.data.w && silence("travail"))); if (l.length && du(735)) out.push({ cle: "notes", t: l.length > 1 ? `${l.length} choses à faire aujourd'hui` : "À faire aujourd'hui", x: l.map(n => n.data.t).slice(0, 4).join(" · "), u: "#jour" });
  }
  if (on("sport") && sport && !fait.sport && du(mn(g.sport)! - 30)) out.push({ cle: "sport", t: `${sport} dans 30 min`, x: "Prends ton sac. Ce soir, tu seras fier d'y être allé.", u: "#jour" });
  if (on("diner") && !fait.diner && du(mn(g.diner)! - 20)) {
    const d1 = new Date(Date.parse(e.jour + "T12:00:00Z") + 864e5).toISOString().slice(0, 10), vite = tous("inventaire").filter(x => x.data.peremption && x.data.peremption >= e.jour && x.data.peremption <= d1).map(x => x.data.nom).slice(0, 2);
    if (plat || vite.length) out.push({ cle: "diner", t: plat ? `Ce soir : ${plat}` : "Le dîner approche", x: vite.length ? `À finir vite : ${vite.join(", ")}.` : "C'est le moment de s'y mettre.", u: "#aujourdhui" });
  }
  if (on("soir") && !jourDoc.bilan && du(mn(g.soir))) out.push({ cle: "soir", t: "Bilan du soir", x: "Trois questions, une minute, et ta journée est bouclée.", u: "#bilan" });
  if (on("semaine") && e.sem === 0 && du(1110)) out.push({ cle: "semaine", t: "Bilan de la semaine", x: "Regarde ce que tu as tenu et choisis 3 priorités.", u: "#semaine" });
  if (on("argent") && e.min >= 600 && e.min < 1260) { const pl = un("cap", "plafonds") ?? { ubereats: 60 }, dep = un("budget", e.jour.slice(0, 7))?.depenses ?? [];
    for (const [k, nom] of PLAF) { const max = +pl[k], s = dep.filter((x: any) => x.type === k).reduce((a: number, x: any) => a + +x.montant, 0); if (max > 0 && s >= max * .8) out.push({ cle: (s >= max ? "max-" : "haut-") + k, mois: true, t: s >= max ? `${nom} : plafond atteint` : `${nom} : bientôt au plafond`, x: `${Math.round(s)} € sur ${Math.round(max)} € ce mois-ci.`, u: "#argent" }); } }
  return out;
}
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const url64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const coller = (...a: Uint8Array[]) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { r.set(x, i); i += x.length; } return r; };
const txt = (s: string) => new TextEncoder().encode(s);
async function hkdf(sel: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) { const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]); return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info }, k, n * 8)); }
export async function chiffrer(message: string, p256dh: string, auth: string) {
  const ua = b64(p256dh), sel = crypto.getRandomValues(new Uint8Array(16));
  const moi = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair, pub = new Uint8Array(await crypto.subtle.exportKey("raw", moi.publicKey));
  const eux = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const com = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: eux }, moi.privateKey, 256));
  const ikm = await hkdf(b64(auth), com, coller(txt("WebPush: info\0"), ua, pub), 32);
  const cle = await crypto.subtle.importKey("raw", await hkdf(sel, ikm, txt("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]), iv = await hkdf(sel, ikm, txt("Content-Encoding: nonce\0"), 12);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, coller(txt(message), new Uint8Array([2]))));
  return coller(sel, new Uint8Array([0, 0, 16, 0, pub.length]), pub, c);
}
export async function jeton(aud: string, jwk: JsonWebKey) {
  const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const t = url64(txt(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + url64(txt(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: "https://orc2208.github.io/mes-repas/" })));
  return t + "." + url64(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, txt(t))));
}
