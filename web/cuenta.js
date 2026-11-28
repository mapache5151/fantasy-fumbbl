// Inicio de sesion, registro, unirse a la liga, panel de admin e historial (fase 2, paso 1).
import { SECCIONES, INFO } from "./ajustes_info.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

// Configuracion publica del proyecto (no es secreta: identifica el proyecto, la seguridad esta en el servidor)
const app = initializeApp({
  apiKey: "AIzaSyCkWWF1x-8dJSeu01P4mPcc9ISt6YnDdkM",
  authDomain: "fantasy-fumbbl.firebaseapp.com",
  projectId: "fantasy-fumbbl",
  appId: "1:613206493240:web:76764445bf3ec3f5ea3ecd",
  messagingSenderId: "613206493240",   // necesario para las notificaciones al movil
});
const auth = getAuth(app);
export const LIGA = window.LIGA_ACTUAL || "fumbowl";
export const C = { user: null, yo: null, liga: null, miembros: [], historial: [], cargando: false };

export const $ = (s) => document.querySelector(s);
export const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fecha = (iso) => (iso ? new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : "");

export function aviso(txt) {
  const d = document.createElement("div");
  d.className = "mensaje"; d.textContent = txt;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 4000);
}

export async function api(ruta, cuerpo) {
  const h = {};
  if (C.user) h.authorization = "Bearer " + (await C.user.getIdToken());
  const r = await fetch("/api/" + ruta, cuerpo ? { method: "POST", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify(cuerpo) } : { headers: h });
  const j = await r.json().catch(() => ({ error: "Respuesta no válida del servidor" }));
  if (!r.ok) throw new Error(j.error || "Error");
  return j;
}

// ---------- estado de la cuenta ----------
export const miMiembro = () => C.user && C.miembros.find((m) => m.uid === C.user.uid);
const soyAdmin = () => !!(C.yo && C.liga && (C.yo.superadmin || C.liga.admin_uid === C.user.uid || (C.liga.coadmins || []).includes(C.user.uid)));
const soyAdminPrincipal = () => !!(C.yo && C.liga && (C.yo.superadmin || C.liga.admin_uid === C.user.uid));

export async function recargarLiga() {
  try {
    const j = await api("liga?l=" + LIGA);
    C.liga = j.liga; C.miembros = j.miembros; C.historial = null;   // el historial se carga al abrir su pestaña
  } catch (e) { C.liga = null; C.miembros = []; C.historial = []; }
}

async function recargarTodo() {
  // las dos peticiones a la vez: la cuenta y la liga no dependen una de otra
  const [yo] = await Promise.all([C.user ? api("yo").catch(() => null) : null, recargarLiga()]);
  C.yo = yo;
  pintarCabecera();
  ponerPestanas();
  if (C.liga && C.liga.nombre) { const ln = document.getElementById("liga"); if (ln) ln.textContent = C.liga.nombre; }
  if (C.user && C.yo && !C.yo.nick) pedirNick();
  if (C.yo && C.yo.nick) estado.manager = null;   // que Plantillas muestre la propia al entrar
  window.pintar();
}

function pintarCabecera() {
  const c = $("#cuenta");
  if (!c) return;
  if (!C.user) { c.innerHTML = `<button class="btn" id="entrar">Entrar con Google</button>`; $("#entrar").onclick = entrar; if (window.trasCabecera) window.trasCabecera(); return; }
  const nick = C.yo && C.yo.nick ? C.yo.nick : "sin nick";
  c.innerHTML = `<span class="sub">${esc(nick)}</span><button class="btn sec" id="salir">Salir</button>`;
  $("#salir").onclick = () => signOut(auth);
  if (window.trasCabecera) window.trasCabecera();
}

async function entrar() {
  const p = new GoogleAuthProvider();
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (/popup-blocked|operation-not-supported/.test(e.code || "")) await signInWithRedirect(auth, p);
    else if (!/popup-closed|cancelled-popup/.test(e.code || "")) aviso("No se pudo entrar: " + (e.message || e));
  }
}

function pedirNick() {
  if ($("#modalNick")) return;
  const m = document.createElement("div");
  m.className = "modal"; m.id = "modalNick";
  m.innerHTML = `<div class="caja"><h3>Elige tu nick</h3>
    <div class="aviso">Tu nick debe coincidir con tu nick de FUMBBL.</div>
    <div class="fila"><input id="nickNuevo" maxlength="30" placeholder="Tu nick de FUMBBL" style="flex:1"></div>
    <p class="sub">Solo se puede elegir una vez. Si te equivocas, mapache515 puede cambiarlo.</p>
    <div class="fila"><button class="btn" id="nickOk">Guardar</button><button class="btn sec" id="nickNo">Ahora no</button></div></div>`;
  document.body.appendChild(m);
  $("#nickNo").onclick = () => m.remove();
  $("#nickOk").onclick = async () => {
    const b = $("#nickOk"); b.disabled = true;
    try { await api("registro", { nick: $("#nickNuevo").value }); m.remove(); aviso("Nick guardado"); await recargarTodo(); }
    catch (e) { aviso(e.message); b.disabled = false; }
  };
}

// ---------- pestañas nuevas ----------
function ponerPestanas() {
  const nav = $("#pestanas");
  const quiero = [];
  const mm = miMiembro();
  if (mm && mm.estado === "aprobado") quiero.push(["mi_equipo", "Mi equipo"], ["mercado", "Mercado"], ["chat", "Chat"]);
  quiero.push(["mi_liga", "Mi liga"], ["historial", "Historial"]);
  if (soyAdmin()) quiero.push(["admin", "Admin"]);
  if (C.yo && C.yo.superadmin) quiero.push(["superadmin", "mapache515"]);
  nav.querySelectorAll("button[data-extra]").forEach((b) => b.remove());
  for (const [v, t] of quiero) {
    const b = document.createElement("button");
    b.dataset.v = v; b.dataset.extra = "1"; b.textContent = t;
    b.onclick = () => { estado.vista = v; window.pintar(); };
    nav.appendChild(b);
  }
  const ct = document.getElementById("pestContacto"); if (ct) nav.appendChild(ct);
}

// equipos de la liga, sacados de los partidos ya importados
let equipos = null;
async function cargarEquipos() {
  if (equipos) return equipos;
  const r = await fetch(`datos/${LIGA}/partidos.json?v=` + Date.now());
  const p = r.ok ? await r.json() : {};
  const e = {};
  for (const x of Object.values(p)) for (const l of ["local", "visitante"]) if (x[l]) e[x[l].id] = x[l];
  equipos = Object.values(e).sort((a, b) => a.nombre.localeCompare(b.nombre));
  return equipos;
}

function vistaMiLiga() {
  return cuentaMiLiga() + (C.liga ? reglasLiga() : "");
}

// Reglas de la liga en solo lectura: todos los managers (y visitantes) pueden verlas
function reglasLiga() {
  if (!REGLAS_BASE) return `<div class="caja"><h3>Reglas de la liga</h3><p class="sub">Cargando…</p></div>`;
  const fmt = (x) => (Array.isArray(x) ? x.join(", ") : x === true ? "sí" : x === false ? "no" : x === null || x === undefined ? "sin límite" : String(x).replace(".", ","));
  const todos = ajustesPlanos(mezclar(REGLAS_BASE, C.liga.ajustes));
  const cambiados = todos.filter(([r, v]) => INFO[r] && valorBase(r) !== undefined && JSON.stringify(valorBase(r)) !== JSON.stringify(v)).length;
  return `<div class="caja"><h3>Reglas de la liga</h3>
    <p class="sub">Así está configurada esta liga. Solo el admin puede cambiar las reglas, y cada cambio queda en el Historial.
    ${cambiados ? `Ajustes cambiados por el admin: ${cambiados} (marcados en dorado, con el valor por defecto debajo).` : "Todos los ajustes tienen su valor por defecto."}</p>
    ${tablaPuntos(Object.fromEntries(todos))}
    ${Object.entries(SECCIONES).map(([sec, titulo]) => {
      if (sec === "puntos") return "";
      const filas = todos.filter(([r]) => r.startsWith(sec + ".") && INFO[r]);
      if (!filas.length) return "";
      return `<details ${sec === "puntos" ? "open" : ""} style="margin-top:8px"><summary style="cursor:pointer;color:var(--oro);font-weight:600">${esc(titulo)}</summary>` + filas.map(([r, v]) => {
        const def = valorBase(r);
        const distinto = def !== undefined && JSON.stringify(def) !== JSON.stringify(v);
        return `<div class="fila" style="border-bottom:1px solid var(--linea);padding:5px 0;align-items:flex-start;flex-wrap:nowrap">
          <div style="flex:1">${esc(INFO[r])}${distinto ? `<div class="sub">por defecto: ${esc(fmt(def))}</div>` : ""}</div>
          <b style="white-space:nowrap;${distinto ? "color:var(--oro)" : ""}">${esc(fmt(v))}</b></div>`;
      }).join("") + `</details>`;
    }).join("")}</div>`;
}

// tabla de puntos en tarjetas por grupos
const GRUPOS_PUNTOS = [
  ["Partido", "🏟", [["jugar_partido", "Jugar el partido"], ["victoria_equipo", "Su equipo gana"], ["empate_equipo", "Su equipo empata"], ["mvp", "MVP"], ["equipo_concede", "Su equipo concede"]]],
  ["Balón", "🏈", [["touchdown", "Touchdown"], ["pase_completado", "Pase completado"], ["intercepcion", "Intercepción"], ["desvio", "Desvío de pase"]]],
  ["Violencia", "💥", [["ko_causado_placaje", "KO con placaje"], ["ko_causado_falta", "KO con falta"], ["baja_causada_placaje", "Baja con placaje"], ["baja_causada_falta", "Baja con falta"],
    ["baja_causada_otros_medios", "Baja por otros medios"], ["extra_lesion_grave_causada", "Extra: la baja deja lesión permanente"], ["extra_muerte_causada", "Extra: la baja es una muerte"],
    ["extra_muerte_por_subida_del_muerto", "Extra: por cada subida del muerto"], ["extra_muerte_star_player_por_cada_50k", "Extra: matar a un Star Player (cada 50k)"]]],
  ["Penalizaciones", "⚠", [["sufrir_lesion", "Sufrir una lesión"], ["sufrir_lesion_grave", "Sufrir una lesión permanente"], ["morir", "Morir"],
    ["expulsado_falta", "Expulsado por falta"], ["expulsado_arma_secreta", "Expulsado por arma secreta"], ["turnover_propio", "Cada turnover que provoca"]]],
];
function tablaPuntos(aj) {
  const num = (x) => (x > 0 ? "+" : x < 0 ? "−" : "") + String(Math.abs(x)).replace(".", ",");
  return `<h4 style="margin:14px 0 8px;color:var(--oro)">Cómo se ganan los puntos</h4>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px">
  ${GRUPOS_PUNTOS.map(([titulo, ico, filas]) => `<div style="background:var(--fondo);border:1px solid var(--linea);border-radius:10px;padding:10px 12px">
    <div style="font-weight:700;margin-bottom:6px">${ico} ${esc(titulo)}</div>
    ${filas.filter(([k]) => aj["puntos." + k] !== undefined).map(([k, txt]) => {
      const v = Number(aj["puntos." + k]) || 0, def = valorBase("puntos." + k), cambiado = def !== undefined && Number(def) !== v;
      const color = v > 0 ? "var(--verde)" : v < 0 ? "var(--rojo)" : "var(--suave)";
      return `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:4px 0;border-top:1px solid var(--linea);${v === 0 ? "opacity:.55" : ""}">
        <span>${esc(txt)}${cambiado ? `<div class="sub">por defecto: ${num(Number(def))}</div>` : ""}</span>
        <span style="min-width:46px;text-align:center;font-weight:700;border-radius:12px;padding:1px 8px;color:${cambiado ? "var(--oro)" : color};border:1px solid ${cambiado ? "var(--oro)" : color}">${num(v)}</span></div>`;
    }).join("")}</div>`).join("")}</div>
  <p class="sub" style="margin-top:6px">Un jugador solo puntúa para ti en las jornadas en que está entre tus 11 convocados.</p>`;
}

function cuentaMiLiga() {
  if (!C.user) return `<div class="aviso">Entra con tu cuenta de Google para unirte al fantasy.</div>`;
  if (!C.yo || !C.yo.nick) return `<div class="aviso">Primero elige tu nick. <button class="btn" id="abrirNick">Elegir nick</button></div>`;
  if (!C.liga) return `<div class="aviso">Esta liga todavía no está abierta.</div>`;
  const m = miMiembro();
  if (m && m.estado === "aprobado") return `<div class="caja"><h3>Estás dentro de ${esc(C.liga.nombre)}</h3>
    <p>Saldo: <b>${m.saldo}k</b>. Presupuesto con el que entraste: ${m.saldo_inicial}k. Empiezas a puntuar desde la jornada ${m.jornada_alta}.</p>
    <p class="sub">Tu plantilla aparece en la pestaña Plantillas tras la próxima actualización de datos.</p></div>`;
  if (m && m.estado === "pendiente") return `<div class="caja"><h3>Solicitud enviada</h3><p>Tu solicitud para unirte a ${esc(C.liga.nombre)} está pendiente. El admin la revisará.</p>
    ${m.aviso_nick ? `<div class="aviso rojo">Tu nick no coincide con el entrenador del equipo que elegiste (${esc(m.entrenador_fumbbl)}). El admin lo verá.</div>` : ""}</div>`;
  if (m && m.estado === "expulsado" && !m.readmitible) return `<div class="aviso rojo">Fuiste expulsado de esta liga. Solo el admin puede permitirte volver.</div>`;
  const rech = m && m.estado === "rechazado" ? `<div class="aviso rojo">Tu solicitud anterior fue rechazada. Puedes volver a pedirlo.</div>` : "";
  return `${rech}<div class="caja"><h3>Unirse a ${esc(C.liga.nombre)}</h3>
    <div class="fila"><label><input type="radio" name="part" value="si" checked> Juego en la liga de FUMBBL</label>
    <label><input type="radio" name="part" value="no"> Solo juego al fantasy</label></div>
    <div class="fila" id="filaEquipo"><select id="selEquipo" style="flex:1"><option value="">Cargando equipos…</option></select></div>
    <div class="fila"><button class="btn" id="solicitar">Pedir unirme</button></div>
    <p class="sub">El admin aprobará tu solicitud. Al aprobarla recibirás 11 jugadores al azar.</p></div>`;
}

function vistaHistorial() {
  if (!C.liga) return `<div class="aviso">Esta liga todavía no está abierta.</div>`;
  if (C.historial === null) {
    C.historial = [];
    api("historial?l=" + LIGA).then((j) => { C.historial = j.historial; window.pintar(); }).catch((e) => aviso(e.message));
    return `<p class="sub">Cargando…</p>`;
  }
  if (!C.historial.length) return `<div class="aviso">Todavía no hay acciones.</div>`;
  return `<p class="sub">Todo lo que hacen mapache515, el admin y los co-admins queda aquí, a la vista de todos.</p>
  <div class="scroll"><table class="tabla"><thead><tr><th>Fecha</th><th>Quién</th><th>Qué</th></tr></thead><tbody>
  ${C.historial.map((h) => `<tr><td class="sub">${fecha(h.fecha)}</td><td><b>${esc(h.nick)}</b>${h.rol === "superadmin" ? "" : `<div class="sub">${esc(h.rol)}</div>`}</td>
    <td>${esc(h.accion)}${h.detalle ? `<div class="sub">${esc(h.detalle)}</div>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
}

// valores por defecto (reglas base del servidor)
let REGLAS_BASE = null;
api("reglas_base").then((r) => { REGLAS_BASE = r; if (estado.vista === "admin" || estado.vista === "mi_liga") window.pintar(); }).catch(() => {});
// reglas base + las de la liga (lo de la liga manda)
function mezclar(base, liga) {
  if (!base || typeof base !== "object" || Array.isArray(base)) return liga === undefined ? base : liga;
  const out = { ...base };
  for (const [k, v] of Object.entries(liga || {})) out[k] = v && typeof v === "object" && !Array.isArray(v) ? mezclar(base[k], v) : v;
  return out;
}
function valorBase(ruta) {
  let o = REGLAS_BASE;
  for (const k of ruta.split(".")) { if (o === null || o === undefined) return undefined; o = o[k]; }
  return o;
}

// ajustes que se pueden cambiar desde el panel (valores simples)
function ajustesPlanos(obj, pre = "") {
  const out = [];
  for (const [k, v] of Object.entries(obj || {})) {
    if (k.startsWith("_")) continue;
    const ruta = pre ? pre + "." + k : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) out.push(...ajustesPlanos(v, ruta));
    else if (typeof v === "number" || typeof v === "boolean" || v === null || (Array.isArray(v) && v.every((x) => typeof x === "number"))) out.push([ruta, v]);
  }
  return out;
}

function vistaAdmin() {
  if (!C.yo) return `<div class="aviso">Entra con tu cuenta.</div>`;
  if (!C.liga) return `<div class="aviso">Esta liga no existe. mapache515 puede crearla desde su pestaña.</div>`;
  if (!soyAdmin()) return `<div class="aviso">No eres admin de esta liga.</div>`;
  const pend = C.miembros.filter((m) => m.estado === "pendiente");
  const act = C.miembros.filter((m) => m.estado === "aprobado");
  const exp = C.miembros.filter((m) => m.estado === "expulsado");
  const co = new Set(C.liga.coadmins || []);
  const jornadas = (D.clas && D.clas.jornadas) || [];
  const cierres = C.liga.cierres || {};
  const b = (acc, uid, txt, cls = "sec") => `<button class="btn ${cls}" data-acc="${acc}" data-uid="${esc(uid)}">${txt}</button>`;
  return `<p class="sub">Admin: <b>${esc(C.liga.admin_nick)}</b>${co.size ? ` · Co-admins: ${C.miembros.filter((m) => co.has(m.uid)).map((m) => esc(m.nick)).join(", ")}` : ""}. Todo lo que hagas aquí queda en el Historial.</p>
  <div class="caja"><h3>Solicitudes pendientes (${pend.length})</h3>
    ${pend.length ? pend.map((m) => `<div class="fila"><b>${esc(m.nick)}</b>
      <span class="sub">${m.participa ? `juega con ${esc(m.equipo_nombre)} (entrenador ${esc(m.entrenador_fumbbl)})` : "solo fantasy"} · ${fecha(m.solicitud)}</span>
      ${m.aviso_nick ? `<span class="chip muerto">el nick no coincide con el entrenador</span>` : ""}
      ${b("aprobar", m.uid, "Aprobar y repartir", "")} ${b("rechazar", m.uid, "Rechazar", "peligro")}</div>`).join("") : `<p class="sub">No hay solicitudes.</p>`}</div>
  <div class="caja"><h3>Managers (${act.length})</h3>
    ${act.map((m) => `<div class="fila"><b>${esc(m.nick)}</b>${m.uid === C.liga.admin_uid ? ` <span class="chip cerrada">admin</span>` : co.has(m.uid) ? ` <span class="chip abierta">co-admin</span>` : ""}
      <span class="sub">saldo ${m.saldo}k · ${m.participa ? esc(m.equipo_nombre) : "solo fantasy"}</span>
      ${soyAdminPrincipal() && m.uid !== C.liga.admin_uid ? (co.has(m.uid) ? b("coadmin_quitar", m.uid, "Quitar co-admin") : b("coadmin_poner", m.uid, "Hacer co-admin")) + b("ceder", m.uid, "Cederle el admin") : ""}
      ${C.yo.superadmin ? b("nick", m.uid, "Cambiar nick") : ""}
      ${m.uid !== C.liga.admin_uid ? b("expulsar", m.uid, "Expulsar", "peligro") : ""}</div>`).join("") || `<p class="sub">Todavía no hay managers.</p>`}
    ${exp.length ? `<p class="sub">Expulsados: ${exp.map((m) => `${esc(m.nick)} ${m.readmitible ? "(puede volver)" : b("readmitir", m.uid, "Permitir volver")}`).join(" · ")}</p>` : ""}</div>
  <div class="caja"><h3>Jornadas</h3><p class="sub">Cierra una jornada si quedan partidos suspendidos. Los partidos de esa jornada jugados después no puntúan. Se aplica en la próxima actualización de datos.</p>
    <p class="sub"><b>Cancelar jornada:</b> la jornada no da puntos de clasificación, ni dinero, ni primas a nadie. Sirve para empezar el fantasy en una liga que ya ha empezado. Los puntos de los jugadores se siguen viendo.</p>
    ${jornadas.map((j) => { const canc = (C.liga.canceladas || {})[j.n]; return `<div class="fila">Jornada ${j.n}: ${j.jugados}/${j.total} jugados
      ${canc ? `<span class="chip muerto">cancelada</span>${b("restaurar_jornada", j.n, "Restaurar")}`
        : (cierres[j.n] ? `<span class="chip cerrada">cerrada a mano ${esc(cierres[j.n].replace("T", " "))}</span>${b("abrir_jornada", j.n, "Reabrir")}`
          : j.cerrada ? `<span class="chip cerrada">terminada</span>` : b("cerrar_jornada", j.n, "Dar por terminada")) + b("cancelar_jornada", j.n, "Cancelar jornada", "peligro")}</div>`; }).join("")}</div>
  ${cajaSubastas()}
  ${soyAdminPrincipal() ? cajaTorneos() : ""}
  <div class="caja"><h3>Ajustes de la liga</h3><p class="sub">Para listas (por ejemplo primas) escribe los números separados por comas. Los cambios quedan en el Historial.</p>
    ${Object.entries(SECCIONES).map(([sec, titulo]) => {
      const filas = ajustesPlanos(mezclar(REGLAS_BASE || {}, C.liga.ajustes)).filter(([r]) => r.startsWith(sec + ".") && INFO[r]);
      if (!filas.length) return "";
      return `<h4 style="margin:16px 0 6px;color:var(--oro)">${esc(titulo)}</h4>` + filas.map(([r, v]) => {
        const def = valorBase(r);
        const fmt = (x) => (Array.isArray(x) ? x.join(", ") : x === true ? "sí" : x === false ? "no" : x === null || x === undefined ? "sin límite" : x);
        const distinto = def !== undefined && JSON.stringify(def) !== JSON.stringify(v);
        return `<div class="fila" style="border-bottom:1px solid var(--linea);padding-bottom:6px;align-items:flex-start">
          <div style="flex:1"><div>${esc(INFO[r])}</div><div class="sub">${esc(r)} · por defecto: <b>${esc(fmt(def))}</b>${distinto ? ` · <span style="color:var(--oro)">cambiado</span>` : ""}</div></div>
          ${typeof v === "boolean" ? `<select data-ruta="${esc(r)}"><option value="true" ${v ? "selected" : ""}>sí</option><option value="false" ${!v ? "selected" : ""}>no</option></select>`
            : `<input data-ruta="${esc(r)}" value="${esc(Array.isArray(v) ? v.join(", ") : v ?? "")}" style="width:110px">`}
          <button class="btn sec" data-guardar="${esc(r)}">Guardar</button></div>`;
      }).join("");
    }).join("")}</div>`;
}

// fin de la ronda de subasta: el admin la sincroniza con las jornadas
function cajaSubastas() {
  const mer = C.liga.mercado || {};
  const dias = ((C.liga.ajustes || {}).mercado || {}).subasta_dias_por_ronda || 14;
  const local = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  return `<div class="caja"><h3>Subastas</h3>
    <p class="sub">Cada ronda de subasta dura ${dias} días y la siguiente empieza justo cuando acaba la anterior. Aquí puedes mover el final de la ronda actual para que coincida con las jornadas; las siguientes rondas irán seguidas desde esa hora. Las pujas en prórroga no se tocan.</p>
    ${mer.fin_ronda ? `<p>Ronda ${mer.ronda || 1}: termina el <b>${fecha(mer.fin_ronda)}</b></p>` : `<p class="sub">La primera ronda empezará cuando alguien abra el Mercado.</p>`}
    <div class="fila"><span>Nuevo final (hora de tu dispositivo):</span><input type="datetime-local" id="finSubasta" value="${mer.fin_ronda ? local(mer.fin_ronda) : ""}">
      <button class="btn" id="guardarFinSubasta">Guardar</button></div></div>`;
}

// torneos de FUMBBL de la liga (lo que se leyo en la ultima importacion)
const ESTADO_LIGA = {};
function cajaTorneos() {
  if (ESTADO_LIGA[LIGA] === undefined) {
    ESTADO_LIGA[LIGA] = null;
    fetch(`datos/${LIGA}/estado.json?v=${Date.now()}`).then((r) => (r.ok ? r.json() : false)).catch(() => false)
      .then((e) => { ESTADO_LIGA[LIGA] = e; window.pintar(); });
  }
  const e = ESTADO_LIGA[LIGA];
  const ex = new Set((C.liga.torneos_excluidos || []).map(Number));
  const desf = C.liga.desfases || {};
  return `<div class="caja"><h3>Torneos</h3>
    <p class="sub">Los torneos de FUMBBL que cuentan en esta liga. Los torneos nuevos del grupo (por ejemplo, unos playoffs) entran solos en la siguiente importación, y sus jornadas van detrás de las que ya hay. Si no quieres que cuenten, quítalos. Los cambios se aplican en la próxima importación.</p>
    ${e === null ? `<p class="sub">Cargando…</p>` : !e ? `<p class="sub">Todavía no se ha hecho ninguna importación de esta liga.</p>`
      : e.torneos.filter((t) => !ex.has(Number(t.id))).map((t) => `<div class="fila" style="margin:3px 0"><span>${esc(t.nombre)}</span> <span class="sub">${esc(t.estado || "")} · ronda 1 = jornada</span>
        <input type="number" min="1" max="99" value="${desf[t.id] !== undefined ? desf[t.id] + 1 : (t.desde || 1)}" data-adesde="${t.id}" style="width:58px;padding:2px 6px">
        <button class="btn sec" data-acc="desfase_torneo" data-uid="${t.id}">Cambiar</button>
        <button class="btn sec" data-acc="excluir_torneo" data-uid="${t.id}">Quitar</button></div>`).join("")}
    ${[...ex].map((t) => `<div class="fila" style="margin:3px 0;opacity:.65"><span>${esc(((e && e.torneos.find((x) => Number(x.id) === t)) || {}).nombre || "Torneo " + t)} (quitado)</span>
      <button class="btn sec" data-acc="incluir_torneo" data-uid="${t}">Volver a añadir</button></div>`).join("")}</div>`;
}

async function accionAdmin(acc, uid) {
  const m = C.miembros.find((x) => x.uid === uid);
  const nom = m ? m.nick : uid;
  const textos = { aprobar: `¿Aprobar a ${nom}? Recibirá 11 jugadores al azar.`, rechazar: `¿Rechazar la solicitud de ${nom}?`,
    expulsar: `¿Expulsar a ${nom}? Sus jugadores quedarán libres y su dinero y su clasificación desaparecerán. No se puede deshacer.`,
    ceder: `¿Ceder el puesto de admin a ${nom}? Dejarás de ser admin.`, cerrar_jornada: `¿Dar por terminada la jornada ${uid}?`, abrir_jornada: `¿Reabrir la jornada ${uid}?`,
    cancelar_jornada: `¿Cancelar la jornada ${uid}? No dará puntos de clasificación, ni dinero, ni primas a nadie. Se puede restaurar después.`,
    restaurar_jornada: `¿Restaurar la jornada ${uid}? Volverá a contar para la clasificación y el dinero.`,
    excluir_torneo: "¿Quitar este torneo de la liga? Sus partidos dejarán de contar desde la próxima importación (puntos, clasificación y dinero se recalculan).",
    incluir_torneo: "¿Volver a añadir este torneo? Sus partidos volverán a contar desde la próxima importación.",
    desfase_torneo: "¿Cambiar la jornada en la que empieza este torneo? Sus partidos se recolocarán en la próxima importación." };
  const cuerpo = { liga: LIGA, accion: acc, uid };
  if (["cerrar_jornada", "abrir_jornada", "cancelar_jornada", "restaurar_jornada"].includes(acc)) { cuerpo.jornada = uid; delete cuerpo.uid; }
  if (["excluir_torneo", "incluir_torneo", "desfase_torneo"].includes(acc)) {
    cuerpo.torneo = uid; delete cuerpo.uid;
    if (acc === "desfase_torneo") cuerpo.desde = (document.querySelector(`[data-adesde="${CSS.escape(uid)}"]`) || {}).value;
  }
  if (acc === "nick") { const n = prompt(`Nuevo nick para ${nom}:`, nom); if (!n) return; cuerpo.nick = n; }
  else if (textos[acc] && !confirm(textos[acc])) return;
  try {
    const r = await api("admin", cuerpo);
    aviso(acc === "aprobar" ? `${nom} aprobado: ${r.jugadores.length} jugadores por ${r.coste}k, saldo ${r.saldo}k` : "Hecho");
    await recargarLiga(); window.pintar();
  } catch (e) { aviso(e.message); }
}

// enganches despues de pintar cada vista
window.trasPintar = () => {
  const fs = $("#guardarFinSubasta");
  if (fs) fs.onclick = async () => {
    const v = $("#finSubasta").value;
    if (!v) return aviso("Elige una fecha y hora");
    const iso = new Date(v).toISOString();
    if (!confirm(`¿La ronda de subasta actual terminará el ${new Date(iso).toLocaleString()}? Las siguientes rondas irán seguidas desde ahí.`)) return;
    try { const r = await api("admin", { liga: LIGA, accion: "fin_subasta", fin: iso }); aviso(`Hecho. ${r.subastas} subastas cambiadas`); await recargarLiga(); window.pintar(); }
    catch (e) { aviso(e.message); }
  };
  // temporada terminada: aviso arriba en todas las pestanas
  if (C.liga && C.liga.archivada && !$("#avisoArchivada")) {
    const d = document.createElement("div");
    d.id = "avisoArchivada"; d.className = "aviso";
    d.innerHTML = `Esta temporada ya ha terminado: solo se puede consultar.${C.liga.temporada_siguiente ? ` <a href="?l=${encodeURIComponent(C.liga.temporada_siguiente)}" style="color:var(--oro)">Ir a la nueva temporada</a>` : ""}`;
    $("#vista").prepend(d);
  }
  if (window.trasPintarMercado) window.trasPintarMercado();
  if (window.trasPintarLigas) window.trasPintarLigas();
  const n = $("#abrirNick"); if (n) n.onclick = pedirNick;
  document.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => accionAdmin(b.dataset.acc, b.dataset.uid)));
  document.querySelectorAll("[data-guardar]").forEach((b) => (b.onclick = async () => {
    const r = b.dataset.guardar;
    const v = document.querySelector(`[data-ruta="${CSS.escape(r)}"]`).value;
    try { await api("admin", { liga: LIGA, accion: "ajuste", ruta: r, valor: v }); aviso("Ajuste guardado"); await recargarLiga(); window.pintar(); }
    catch (e) { aviso(e.message); }
  }));
  const sel = $("#selEquipo");
  if (sel && sel.options.length === 1) cargarEquipos().then((eq) => {
    sel.innerHTML = `<option value="">Elige tu equipo</option>` + eq.map((e) => `<option value="${esc(e.id)}">${esc(e.nombre)} (${esc(e.entrenador)})</option>`).join("");
  });
  document.querySelectorAll('input[name="part"]').forEach((r) => (r.onchange = () => { $("#filaEquipo").style.display = r.value === "si" && r.checked ? "" : r.checked ? "none" : $("#filaEquipo").style.display; }));
  const so = $("#solicitar");
  if (so) so.onclick = async () => {
    const participa = document.querySelector('input[name="part"]:checked').value === "si";
    so.disabled = true;
    try {
      const r = await api("solicitar", { liga: LIGA, participa, equipo_fumbbl: participa ? $("#selEquipo").value : null });
      aviso(r.aviso_nick ? "Solicitud enviada. Ojo: tu nick no coincide con el entrenador de ese equipo" : "Solicitud enviada");
      await recargarLiga(); window.pintar();
    } catch (e) { aviso(e.message); so.disabled = false; }
  };
};

window.miNick = () => (C.yo && C.yo.nick) || null;
window.VISTAS = Object.assign(window.VISTAS || {}, { mi_liga: vistaMiLiga, historial: vistaHistorial, admin: vistaAdmin });

onAuthStateChanged(auth, async (u) => { C.user = u; await recargarTodo(); });
