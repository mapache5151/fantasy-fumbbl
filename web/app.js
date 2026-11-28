// FUMBBL Fantasy - web de consulta (fase 1). Lee los JSON que genera el importador.
const D = {};
window.D = D;
// liga que se esta viendo: ?l=<id> en la direccion, o la ultima vista
const LIGA_ACTUAL = (() => {
  let l = new URLSearchParams(location.search).get("l");
  try { if (l) localStorage.setItem("liga", l); else l = localStorage.getItem("liga"); } catch (e) { /* sin almacenamiento */ }
  return /^[a-z0-9-]{2,40}$/.test(l || "") ? l : "fumbowl";
})();
window.LIGA_ACTUAL = LIGA_ACTUAL;
// si nunca se ha elegido liga, se empieza en la lista de ligas
const PRIMERA_VEZ = (() => { try { return !new URLSearchParams(location.search).get("l") && !localStorage.getItem("liga_vista"); } catch (e) { return false; } })();
try { localStorage.setItem("liga_vista", "1"); } catch (e) { /* nada */ }
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v, d = 1) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("es-ES", { maximumFractionDigits: d }));
const k = (v) => (v === null || v === undefined ? "–" : num(v, 1) + "k");
let estado = { vista: PRIMERA_VEZ ? "ligas" : "clasificacion", jornada: null, manager: null, busca: "", division: "", orden: "tot", desc: true };
// columnas ordenables de la pestana Jugadores: clave -> [titulo, valor para ordenar, descendente por defecto]
const ORDEN = {
  nombre: ["Jugador", (x) => (x.j.nombre || "").toLowerCase(), false],
  equipo: ["Equipo", (x) => (x.j.equipo_nombre || "").toLowerCase(), false],
  entrenador: ["Entrenador", (x) => (x.j.entrenador || "").toLowerCase(), false],
  tot: ["Puntos", (x) => x.tot, true],
  media: ["Media", (x) => (x.media === null ? -1e9 : x.media), true],
  precio: ["Precio", (x) => x.j.coste || 0, true],
  dueno: ["Dueño", (x) => x.dueno ? x.dueno.toLowerCase() : "\uffff", false],
};

async function cargar(nombre, defecto) {
  try {
    const r = await fetch(`datos/${LIGA_ACTUAL}/${nombre}.json?v=${Date.now()}`);
    return r.ok ? await r.json() : defecto;
  } catch (e) { return defecto; }
}

function duenos() {
  const m = {};
  for (const t of D.clas.managers || []) for (const pid of t.jugadores || []) m[pid] = t.nombre;
  return m;
}

// atributos y habilidades de un jugador (MA ST AG PA AV + habilidades)
// media por partido: puntos totales entre las jornadas en que ha jugado y las cerradas desde su primer partido
// (las cerradas en que no jugo cuentan como 0; las de antes de su primer partido no cuentan)
function mediaJugador(pid) {
  const p = (D.pts && D.pts[pid]) || {};
  const rondas = new Set(Object.keys(p));
  if (!rondas.size) return null;
  const primera = Math.min(...[...rondas].map(Number));
  for (const j of (D.clas && D.clas.jornadas) || []) if (j.cerrada && j.n >= primera) rondas.add(String(j.n));
  const tot = Object.values(p).reduce((a, b) => a + b, 0);
  return rondas.size ? tot / rondas.size : null;
}
window.mediaJugador = mediaJugador;

function statsJugador(j, pid) {
  const med = pid ? mediaJugador(pid) : null;
  if (!j || j.ma === undefined) return med !== null ? `<div class="stats"><b>Media ${num(med)}</b></div>` : "";
  const t = (v, mas) => (v === null || v === undefined || v === 0 ? "-" : v + (mas ? "+" : ""));
  return `<div class="stats">${med !== null ? `<b>Media ${num(med)}</b> · ` : ""}<b>MA</b> ${t(j.ma)} <b>ST</b> ${t(j.st)} <b>AG</b> ${t(j.ag, 1)} <b>PA</b> ${t(j.pa, 1)} <b>AV</b> ${t(j.av, 1)}${(j.habilidades || []).length ? " · " + esc(j.habilidades.join(", ")) : ""}</div>`;
}
window.statsJugador = statsJugador;

// icono de FUMBBL (con permiso): tira de 4 columnas (se usa la primera) y una fila por variante
function iconoJugador(j, tam = 30) {
  if (!j || !j.icono) return "";
  const filas = j.icono_filas || 1, fila = j.icono_fila || 0;
  const y = filas > 1 ? (fila / (filas - 1)) * 100 : 0;
  return `<span class="icono" style="width:${tam}px;height:${tam}px;background-image:url(iconos/${j.icono}.png);background-size:400% ${filas * 100}%;background-position:0 ${y}%"></span>`;
}
window.iconoJugador = iconoJugador;

// primera jornada sin terminar
function jornadaEnJuego() {
  const js = (D.clas && D.clas.jornadas) || [];
  const j = js.find((x) => !x.cerrada);
  return j ? j.n : null;
}
window.jornadaEnJuego = jornadaEnJuego;

function chipEstado(j) {
  if (j && j.estado && j.estado !== "activo") return ` <span class="chip ${j.estado}">${esc(j.estado)}</span>`;
  const n = jornadaEnJuego();
  if (j && j.pierde_jornada && n !== null && j.pierde_jornada >= n) return ` <span class="chip lesionado">lesionado: se pierde la J${j.pierde_jornada}</span>`;
  return "";
}
window.chipEstado = chipEstado;

function vistaClasificacion() {
  const ms = D.clas.managers || [];
  if (!ms.length) return `<div class="aviso">Todavía no se ha hecho el reparto de jugadores. En cuanto el admin lo lance, aquí aparecerá la clasificación.</div>`;
  const jornadas = D.clas.jornadas || [];
  // jornada en juego: la ultima que ya tiene algun partido jugado
  const enJuego = jornadas.filter(j => j.jugados > 0);
  const ult = enJuego.length ? String(enJuego[enJuego.length - 1].n) : (jornadas.length ? String(jornadas[0].n) : null);
  return `<div class="scroll"><table class="tabla ancha"><thead><tr><th>#</th><th>Manager</th><th class="num">Puntos</th>
    <th class="num ocultar-movil">J${ult ?? ""}</th><th class="num">Saldo</th><th class="num ocultar-movil">Plantilla</th></tr></thead><tbody>
    ${ms.map((t) => `<tr class="clic" data-m="${esc(t.nombre)}"><td class="pos">${t.puesto}</td><td>${esc(t.nombre)}</td>
      <td class="num"><b>${num(t.total)}</b></td><td class="num ocultar-movil">${num(ult ? t.por_jornada[ult] : null)}</td>
      <td class="num">${k(t.saldo)}</td><td class="num ocultar-movil">${k(t.valor_plantilla)}</td></tr>`).join("")}
    </tbody></table></div><p class="sub">Pulsa en un manager para ver su plantilla. Los ingresos se cobran al cerrarse cada jornada.</p>`;
}

function vistaJornadas() {
  const js = D.clas.jornadas || [];
  if (!js.length) return `<div class="aviso">Aún no hay jornadas.</div>`;
  // por defecto, la primera jornada que aun no ha terminado (si todas han terminado, la ultima)
  if (estado.jornada === null) estado.jornada = String((js.find((x) => !x.cerrada) || js[js.length - 1]).n);
  const j = js.find((x) => String(x.n) === estado.jornada) || js[js.length - 1];
  const r = String(j.n);
  const filas = (D.clas.managers || []).map((t) => ({ t, p: t.por_jornada[r], i: t.ingresos[r] }))
    .filter((x) => x.p !== null && x.p !== undefined).sort((a, b) => b.p - a.p);
  return `<div class="controles"><select id="selJornada">${js.map((x) => `<option value="${x.n}" ${String(x.n) === r ? "selected" : ""}>Jornada ${x.n}</option>`).join("")}</select>
    ${j.cancelada ? `<span class="chip muerto">Cancelada</span>` : `<span class="chip ${j.cerrada ? "cerrada" : "abierta"}">${j.cerrada ? "Cerrada" : "En juego"}</span>`}
    <span class="sub">${j.jugados} de ${j.total} partidos jugados</span></div>
    ${j.cancelada ? `<div class="aviso">El admin ha cancelado esta jornada: no cuenta para la clasificación ni da dinero ni primas. Los puntos de los jugadores se pueden ver igualmente en la pestaña Jugadores.</div>`
    : filas.length ? `<div class="scroll"><table class="tabla"><thead><tr><th>#</th><th>Manager</th><th class="num">Puntos</th><th class="num">Cobra</th></tr></thead><tbody>
    ${filas.map((x, i) => `<tr class="clic" data-m="${esc(x.t.nombre)}"><td class="pos">${i + 1}</td><td>${esc(x.t.nombre)}</td><td class="num"><b>${num(x.p)}</b></td>
      <td class="num">${j.cerrada ? k(x.i) : '<span class="sub">al cerrar</span>'}</td></tr>`).join("")}</tbody></table></div>` : `<div class="aviso">Sin managers todavía.</div>`}`;
}

function vistaPlantillas() {
  const ms = D.clas.managers || [];
  if (!ms.length) return `<div class="aviso">Todavía no se ha hecho el reparto de jugadores.</div>`;
  // por defecto, la plantilla propia (si has entrado y estas en la liga)
  if (!estado.manager || !ms.find((t) => t.nombre === estado.manager)) estado.manager = (window.miNick && ms.find((t) => t.nombre === window.miNick()) ? window.miNick() : ms[0].nombre);
  const t = ms.find((x) => x.nombre === estado.manager);
  const js = (D.clas.jornadas || []).map((x) => String(x.n));
  const filas = t.jugadores.map((pid) => {
    const j = D.jug[pid] || { nombre: pid };
    const p = D.pts[pid] || {};
    const tot = js.reduce((s, r) => s + (p[r] || 0), 0);
    return { pid, j, p, tot };
  }).sort((a, b) => b.tot - a.tot);
  return `<div class="controles"><select id="selManager">${ms.map((x) => `<option ${x.nombre === t.nombre ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select>
    <span class="sub">${t.puesto}º · ${num(t.total)} puntos · saldo ${k(t.saldo)} · plantilla ${k(t.valor_plantilla)}</span></div>
    <div class="scroll"><table class="tabla ancha"><thead><tr><th>Jugador</th><th class="ocultar-movil">Equipo</th><th class="num ocultar-movil">Precio</th>
    ${js.map((r) => `<th class="num">J${r}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
    ${filas.map((f) => `<tr><td>${iconoJugador(f.j)}<b>${esc(f.j.nombre)}</b>${chipEstado(f.j)}<div class="sub">${esc(f.j.posicion || "")}</div>${statsJugador(f.j, f.pid)}</td>
      <td class="ocultar-movil">${esc(f.j.equipo_nombre || "")}<div class="sub">${esc(f.j.division || "")}</div></td>
      <td class="num ocultar-movil">${k((f.j.coste || 0) / 1000)}</td>
      ${js.map((r) => `<td class="num ${(f.p[r] || 0) < 0 ? "neg" : ""}">${f.p[r] === undefined ? "–" : num(f.p[r])}</td>`).join("")}
      <td class="num"><b>${num(f.tot)}</b></td></tr>`).join("")}</tbody></table></div>`;
}

function vistaJugadores() {
  const due = duenos();
  const divisiones = [...new Set(Object.values(D.jug).map((j) => j.division))].sort();
  const q = estado.busca.toLowerCase();
  const [, valor] = ORDEN[estado.orden] || ORDEN.tot;
  const signo = estado.desc ? -1 : 1;
  const lista = Object.entries(D.jug)
    .filter(([pid, j]) => j.tipo !== "Star" && (!estado.division || j.division === estado.division) &&
      (!q || (j.nombre || "").toLowerCase().includes(q) || (j.equipo_nombre || "").toLowerCase().includes(q) || (j.entrenador || "").toLowerCase().includes(q)))
    .map(([pid, j]) => { const p = D.pts[pid] || {}; const vs = Object.values(p); return { pid, j, tot: vs.reduce((a, b) => a + b, 0), media: mediaJugador(pid), dueno: due[pid] || "" }; })
    .sort((a, b) => { const va = valor(a), vb = valor(b); return va < vb ? -signo : va > vb ? signo : b.tot - a.tot; })
    .slice(0, 100);
  const th = (clave, clase = "") => {
    const flecha = estado.orden === clave ? (estado.desc ? " ▼" : " ▲") : "";
    return `<th class="ordenable ${clase}" data-orden="${clave}">${ORDEN[clave][0]}${flecha}</th>`;
  };
  return `<div class="controles"><input id="busca" placeholder="Buscar jugador, equipo o entrenador" value="${esc(estado.busca)}">
    <select id="selDivision"><option value="">Todas las divisiones</option>${divisiones.map((d) => `<option ${d === estado.division ? "selected" : ""}>${esc(d)}</option>`).join("")}</select>
    <select id="selOrden">${Object.entries(ORDEN).map(([c, o]) => `<option value="${c}" ${c === estado.orden ? "selected" : ""}>Ordenar: ${o[0]}</option>`).join("")}</select></div>
    <div class="scroll"><table class="tabla ancha"><thead><tr>${th("nombre")}${th("equipo", "ocultar-movil")}${th("entrenador", "ocultar-movil")}${th("tot", "num")}
    ${th("media", "num ocultar-movil")}${th("precio", "num ocultar-movil")}${th("dueno")}</tr></thead><tbody>
    ${lista.map((x) => `<tr ${x.dueno ? `class="clic" data-m="${esc(x.dueno)}" title="Ver la plantilla de ${esc(x.dueno)}"` : ""}><td>${iconoJugador(x.j)}<b>${esc(x.j.nombre)}</b>${chipEstado(x.j)}<div class="sub">${esc(x.j.posicion || "")} · ${esc(x.j.raza || "")}</div>${statsJugador(x.j, x.pid)}</td>
      <td class="ocultar-movil">${esc(x.j.equipo_nombre || "")}<div class="sub">${esc(x.j.division || "")}</div></td>
      <td class="ocultar-movil">${esc(x.j.entrenador || "–")}</td>
      <td class="num"><b>${num(x.tot)}</b></td><td class="num ocultar-movil">${x.media === null ? "–" : num(x.media)}</td>
      <td class="num ocultar-movil">${k((x.j.coste || 0) / 1000)}</td><td>${x.dueno ? esc(x.dueno) : (x.j.tipo === "Regular" || x.j.tipo === "Big Guy" ? '<span class="sub">libre</span>' : '<span class="sub">no fichable</span>')}</td></tr>`).join("")}
    </tbody></table></div><p class="sub">Se muestran los 100 primeros con el filtro y el orden actuales. Pulsa en el título de una columna para ordenar; otra vez para invertir.</p>`;
}

function ordenarPor(clave) {
  if (estado.orden === clave) estado.desc = !estado.desc;
  else { estado.orden = clave; estado.desc = ORDEN[clave][2]; }
  pintar();
}

function vistaContacto() {
  return `<div class="caja"><h3>Contacto</h3>
    <p>Cualquier bug, duda o sugerencia, podéis contactarme:</p>
    <p>📧 Correo: <a href="mailto:mapache515yt@gmail.com" style="color:var(--oro)">mapache515yt@gmail.com</a></p>
    <p>💬 Discord: <b>mapache515 #7018</b></p>
    <p>Si quieres añadir tu liga de FUMBBL a la web, también puedes contactarme por ahí.</p></div>`;
}

function pintar() {
  document.querySelectorAll("#pestanas button").forEach((b) => b.classList.toggle("activo", b.dataset.v === estado.vista));
  const v = { clasificacion: vistaClasificacion, jornadas: vistaJornadas, plantillas: vistaPlantillas, jugadores: vistaJugadores, contacto: vistaContacto, ...(window.VISTAS || {}) }[estado.vista] || vistaClasificacion;
  $("#vista").innerHTML = v();
  document.querySelectorAll("tr[data-m]").forEach((tr) => tr.addEventListener("click", () => { estado.manager = tr.dataset.m; estado.vista = "plantillas"; pintar(); }));
  const sj = $("#selJornada"); if (sj) sj.onchange = () => { estado.jornada = sj.value; pintar(); };
  const sm = $("#selManager"); if (sm) sm.onchange = () => { estado.manager = sm.value; pintar(); };
  const sd = $("#selDivision"); if (sd) sd.onchange = () => { estado.division = sd.value; pintar(); };
  const so = $("#selOrden"); if (so) so.onchange = () => ordenarPor(so.value);
  document.querySelectorAll("th[data-orden]").forEach((t) => t.addEventListener("click", () => ordenarPor(t.dataset.orden)));
  if (window.trasPintar) window.trasPintar();
  const bu = $("#busca"); if (bu) bu.oninput = () => { estado.busca = bu.value; const pos = bu.selectionStart; pintar(); const n = $("#busca"); n.focus(); n.setSelectionRange(pos, pos); };
}

async function iniciar() {
  [D.clas, D.jug, D.pts] = await Promise.all([cargar("clasificacion", { managers: [], jornadas: [] }), cargar("jugadores", {}), cargar("puntos_jugadores", {})]);
  $("#liga").textContent = D.clas.liga || "";
  $("#act").textContent = D.clas.actualizado ? "Actualizado: " + new Date(D.clas.actualizado).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : "Sin datos todavía";
  document.querySelectorAll("#pestanas button").forEach((b) => b.addEventListener("click", () => { estado.vista = b.dataset.v; pintar(); }));
  pintar();
}
iniciar();
