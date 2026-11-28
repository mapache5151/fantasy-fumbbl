// Utilidades del backend (Cloudflare Pages Functions).
// - Verifica el token de inicio de sesion de Firebase (Google).
// - Lee y escribe en Firestore con la cuenta de servicio (secreto FIREBASE_SERVICE_ACCOUNT).
// Nada de esto se ve desde el navegador.

const PROYECTO = "fantasy-fumbbl";
const enc = new TextEncoder();

// ---------- respuestas ----------
export const json = (datos, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export class Fallo extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

// ---------- base64url ----------
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const parteJson = (s) => JSON.parse(new TextDecoder().decode(deB64url(s)));

// ---------- token del usuario (Firebase Auth) ----------
let claves = { exp: 0, keys: [] };
async function clavesGoogle() {
  if (Date.now() < claves.exp) return claves.keys;
  const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  const j = await r.json();
  const edad = /max-age=(\d+)/.exec(r.headers.get("cache-control") || "");
  claves = { exp: Date.now() + (edad ? +edad[1] * 1000 : 3600e3), keys: j.keys || [] };
  return claves.keys;
}

export async function usuario(request) {
  const h = request.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) throw new Fallo("Tienes que iniciar sesión", 401);
  const [c, p, f] = token.split(".");
  if (!f) throw new Fallo("Sesión no válida", 401);
  const cab = parteJson(c), dat = parteJson(p);
  const jwk = (await clavesGoogle()).find((k) => k.kid === cab.kid);
  if (!jwk) throw new Fallo("Sesión no válida", 401);
  const clave = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", clave, deB64url(f), enc.encode(`${c}.${p}`));
  const ahora = Date.now() / 1000;
  if (!ok || dat.aud !== PROYECTO || dat.iss !== `https://securetoken.google.com/${PROYECTO}` || !dat.sub || dat.exp < ahora || dat.iat > ahora + 300)
    throw new Fallo("Sesión caducada, vuelve a entrar", 401);
  return { uid: dat.sub, email: (dat.email || "").toLowerCase(), verificado: !!dat.email_verified };
}

// ---------- acceso a Firestore con la cuenta de servicio ----------
let acceso = { exp: 0, token: "" };
export async function tokenServicio(env) {
  if (Date.now() < acceso.exp) return acceso.token;
  if (!env.FIREBASE_SERVICE_ACCOUNT) throw new Fallo("Falta configurar la clave del servidor (FIREBASE_SERVICE_ACCOUNT)", 500);
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const ahora = Math.floor(Date.now() / 1000);
  const cab = b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const cuerpo = b64url(enc.encode(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: ahora, exp: ahora + 3600 })));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const clave = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (x) => x.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const firma = b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", clave, enc.encode(`${cab}.${cuerpo}`)));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${cab}.${cuerpo}.${firma}` });
  const j = await r.json();
  if (!j.access_token) throw new Fallo("No se pudo conectar con la base de datos", 500);
  acceso = { exp: Date.now() + (j.expires_in - 120) * 1000, token: j.access_token };
  return acceso.token;
}

const BASE = `https://firestore.googleapis.com/v1/projects/${PROYECTO}/databases/(default)/documents`;
const NOMBRE = `projects/${PROYECTO}/databases/(default)/documents`;

// valores JS <-> formato de Firestore
function aFs(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(aFs) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, aFs(x)])) } };
}
function deFs(v) {
  if (!v) return null;
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("stringValue" in v) return v.stringValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(deFs);
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, deFs(x)]));
  return null;
}
const campos = (obj) => Object.fromEntries(Object.entries(obj).map(([k, x]) => [k, aFs(x)]));
const doc = (d) => (d && d.name ? Object.assign(deFs({ mapValue: { fields: d.fields || {} } }), { _id: d.name.split("/").pop(), _ut: d.updateTime }) : null);

// ---------- contador de consumo (lecturas y escrituras de Firestore) ----------
export const USO = { lecturas: 0, escrituras: 0, porLiga: {} };
function contar(url, cuerpo, j) {
  const m = /documents\/ligas\/([a-z0-9-]+)/.exec(decodeURIComponent(url)) || (cuerpo && cuerpo.writes && /ligas\/([a-z0-9-]+)/.exec(JSON.stringify(cuerpo.writes[0] || {})));
  const lid = m ? m[1] : "_general";
  let n = 0, w = 0;
  if (cuerpo && cuerpo.writes) w = cuerpo.writes.length;
  else if (Array.isArray(j)) n = Math.max(1, j.filter((x) => x.document).length);
  else if (j && j.documents) n = Math.max(1, j.documents.length);
  else n = 1;
  USO.lecturas += n; USO.escrituras += w;
  const p = (USO.porLiga[lid] = USO.porLiga[lid] || { l: 0, e: 0 });
  p.l += n; p.e += w;
}
// dia de cuota de Firebase (se reinicia a medianoche de California)
export const diaCuota = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }).slice(0, 10);

export async function guardarUso(env) {
  const l = USO.lecturas, e = USO.escrituras, pl = USO.porLiga;
  USO.lecturas = 0; USO.escrituras = 0; USO.porLiga = {};
  if (!l && !e) return;
  const t = [{ fieldPath: "lecturas", increment: { integerValue: String(l) } }, { fieldPath: "escrituras", increment: { integerValue: String(e + 1) } },
    { fieldPath: "peticiones", increment: { integerValue: "1" } }];
  for (const [lid, v] of Object.entries(pl)) {
    if (v.l) t.push({ fieldPath: `liga.\`${lid}\`.l`, increment: { integerValue: String(v.l) } });
    if (v.e) t.push({ fieldPath: `liga.\`${lid}\`.e`, increment: { integerValue: String(v.e) } });
  }
  try {
    await fetch(`${BASE}:commit`, { method: "POST", headers: { authorization: `Bearer ${await tokenServicio(env)}`, "content-type": "application/json" },
      body: JSON.stringify({ writes: [{ update: { name: `${NOMBRE}/uso/${diaCuota()}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: t }] }) });
  } catch (err) { /* el contador nunca debe romper la web */ }
}
let usoCache = { t: 0, v: null };
export async function usoHoy(env) {
  if (Date.now() - usoCache.t < 60e3 && usoCache.v) return usoCache.v;
  const d = await db.leer(env, `uso/${diaCuota()}`);
  usoCache = { t: Date.now(), v: d || { lecturas: 0, escrituras: 0 } };
  return usoCache.v;
}
export const LIMITES = { lecturas: 50000, escrituras: 20000, peticiones: 100000 };

async function fs(env, metodo, url, cuerpo) {
  const r = await fetch(url, { method: metodo, headers: { authorization: `Bearer ${await tokenServicio(env)}`, "content-type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (r.status === 404) { contar(url, null, null); return null; }
  const j = await r.json();
  if (r.ok) contar(url, cuerpo, j);
  if (!r.ok) {
    const err = (Array.isArray(j) ? (j[0] || {}).error : j.error) || {};   // runQuery devuelve una lista
    const msg = err.message || "error";
    throw new Fallo(/FAILED_PRECONDITION|ALREADY_EXISTS|does not match|already exists/i.test(msg + err.status) ? "conflicto" : "Error de la base de datos: " + msg,
      /FAILED_PRECONDITION|ALREADY_EXISTS/.test(err.status) ? 409 : 500);
  }
  return j;
}

export const db = {
  async leer(env, ruta) { return doc(await fs(env, "GET", `${BASE}/${ruta}`)); },
  async lista(env, ruta) {
    const out = [];
    let pag = "";
    do {
      const j = await fs(env, "GET", `${BASE}/${ruta}?pageSize=300${pag ? "&pageToken=" + pag : ""}`);
      for (const d of (j && j.documents) || []) out.push(doc(d));
      pag = j && j.nextPageToken;
    } while (pag);
    return out;
  },
  // operaciones atomicas: todo o nada
  // op: {poner: ruta, datos, soloSiNoExiste?} | {cambiar: ruta, datos} (merge de campos) | {borrar: ruta}
  async lote(env, ops) {
    const writes = ops.map((o) => {
      if (o.incrementar) return { update: { name: `${NOMBRE}/${o.incrementar}`, fields: {} }, updateMask: { fieldPaths: [] },
        updateTransforms: [{ fieldPath: o.campo, increment: { integerValue: String(o.n || 1) } }] };
      if (o.borrar) return o.version ? { delete: `${NOMBRE}/${o.borrar}`, currentDocument: { updateTime: o.version } } : { delete: `${NOMBRE}/${o.borrar}` };
      const w = { update: { name: `${NOMBRE}/${o.poner || o.cambiar}`, fields: campos(o.datos) } };
      if (o.version) w.currentDocument = { updateTime: o.version };
      if (o.cambiar && !o.version) { w.updateMask = { fieldPaths: Object.keys(o.datos).map((k) => "`" + k.replace(/`/g, "\\`") + "`") }; w.currentDocument = { exists: true }; }
      if (o.cambiar && o.version) w.updateMask = { fieldPaths: Object.keys(o.datos).map((k) => "`" + k.replace(/`/g, "\\`") + "`") };
      if (o.soloSiNoExiste) w.currentDocument = { exists: false };
      return w;
    });
    for (let i = 0; i < writes.length; i += 450) await fs(env, "POST", `${BASE}:commit`, { writes: writes.slice(i, i + 450) });
  },
  // consulta: coleccion (ruta relativa a un padre), filtros [[campo, op, valor]], orden [campo, "DESCENDING"|"ASCENDING"], limite
  async consulta(env, padre, coleccion, { filtros = [], orden = null, limite = 0 } = {}) {
    const q = { from: [{ collectionId: coleccion }] };
    const OPS = { "==": "EQUAL", ">": "GREATER_THAN", ">=": "GREATER_THAN_OR_EQUAL", "<": "LESS_THAN", "<=": "LESS_THAN_OR_EQUAL" };
    const fs1 = filtros.map(([c, op, v]) => ({ fieldFilter: { field: { fieldPath: c }, op: OPS[op], value: aFs(v) } }));
    if (fs1.length === 1) q.where = fs1[0];
    else if (fs1.length > 1) q.where = { compositeFilter: { op: "AND", filters: fs1 } };
    if (orden) q.orderBy = [{ field: { fieldPath: orden[0] }, direction: orden[1] || "ASCENDING" }];
    if (limite) q.limit = limite;
    const j = await fs(env, "POST", `${BASE}${padre ? "/" + padre : ""}:runQuery`, { structuredQuery: q });
    return (j || []).filter((x) => x.document).map((x) => doc(x.document));
  },
  nuevoId() { return crypto.randomUUID().replace(/-/g, "").slice(0, 20); },
};

// ---------- datos estaticos de la web (los JSON que genera la importacion) ----------
export async function estatico(context, nombre, lid) {
  if (!/^[a-z0-9-]{2,40}$/.test(String(lid || ""))) return null;
  const url = new URL(`/datos/${lid}/${nombre}.json`, context.request.url);
  const r = await context.env.ASSETS.fetch(new Request(url));
  return r.ok ? r.json() : null;
}

export const ahoraIso = () => new Date().toISOString();
