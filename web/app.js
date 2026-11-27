// FUMBBL Fantasy - web de consulta (fase 1). Lee los JSON que genera el importador.
const D = {};
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v, d = 1) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("es-ES", { maximumFractionDigits: d }));
const k = (v) => (v === null || v === undefined ? "–" : num(v, 1) + "k");
let estado = { vista: "clasificacion", jornada: null, manager: null, busca: "", division: "" };

async function cargar(nombre, defecto) {
  try {
    const r = await fetch(`datos/${nombre}.json?v=${Date.now()}`);
    return r.ok ? await r.json() : defecto;
  } catch (e) { return defecto; }
}

function duenos() {
  const m = {};
  for (const t of D.clas.managers || []) for (const pid of t.jugadores || []) m[pid] = t.nombre;
  return m;
}

function chipEstado(j) {
  return j && j.estado && j.estado !== "activo" ? ` <span class="chip ${j.estado}">${esc(j.estado)}</span>` : "";
}

function vistaClasificacion() {
  const ms = D.clas.managers || [];
  if (!ms.length) return `<div class="aviso">Todavía no se ha hecho el reparto de jugadores. En cuanto el admin lo lance, aquí aparecerá la clasificación.</div>`;
  const jornadas = D.clas.jornadas || [];
  // jornada en juego: la ultima que ya tiene algun partido jugado
  const enJuego = jornadas.filter(j => j.jugados > 0);
  const ult = enJuego.length ? String(enJuego[enJuego.length - 1].n) : (jornadas.length ? String(jornadas[0].n) : null);
  return `<div class="scroll"><table class="tabla"><thead><tr><th>#</th><th>Manager</th><th class="num">Puntos</th>
    <th class="num ocultar-movil">J${ult ?? ""}</th><th class="num">Saldo</th><th class="num ocultar-movil">Plantilla</th></tr></thead><tbody>
    ${ms.map((t) => `<tr class="clic" data-m="${esc(t.nombre)}"><td class="pos">${t.puesto}</td><td>${esc(t.nombre)}</td>
      <td class="num"><b>${num(t.total)}</b></td><td class="num ocultar-movil">${num(ult ? t.por_jornada[ult] : null)}</td>
      <td class="num">${k(t.saldo)}</td><td class="num ocultar-movil">${k(t.valor_plantilla)}</td></tr>`).join("")}
    </tbody></table></div><p class="sub">Pulsa en un manager para ver su plantilla. Los ingresos se cobran al cerrarse cada jornada.</p>`;
}

function vistaJornadas() {
  const js = D.clas.jornadas || [];
  if (!js.length) return `<div class="aviso">Aún no hay jornadas.</div>`;
  if (estado.jornada === null) estado.jornada = String(js[js.length - 1].n);
  const j = js.find((x) => String(x.n) === estado.jornada) || js[js.length - 1];
  const r = String(j.n);
  const filas = (D.clas.managers || []).map((t) => ({ t, p: t.por_jornada[r], i: t.ingresos[r] }))
    .filter((x) => x.p !== null && x.p !== undefined).sort((a, b) => b.p - a.p);
  return `<div class="controles"><select id="selJornada">${js.map((x) => `<option value="${x.n}" ${String(x.n) === r ? "selected" : ""}>Jornada ${x.n}</option>`).join("")}</select>
    <span class="chip ${j.cerrada ? "cerrada" : "abierta"}">${j.cerrada ? "Cerrada" : "En juego"}</span>
    <span class="sub">${j.jugados} de ${j.total} partidos jugados</span></div>
    ${filas.length ? `<div class="scroll"><table class="tabla"><thead><tr><th>#</th><th>Manager</th><th class="num">Puntos</th><th class="num">Cobra</th></tr></thead><tbody>
    ${filas.map((x, i) => `<tr class="clic" data-m="${esc(x.t.nombre)}"><td class="pos">${i + 1}</td><td>${esc(x.t.nombre)}</td><td class="num"><b>${num(x.p)}</b></td>
      <td class="num">${j.cerrada ? k(x.i) : '<span class="sub">al cerrar</span>'}</td></tr>`).join("")}</tbody></table></div>` : `<div class="aviso">Sin managers todavía.</div>`}`;
}

function vistaPlantillas() {
  const ms = D.clas.managers || [];
  if (!ms.length) return `<div class="aviso">Todavía no se ha hecho el reparto de jugadores.</div>`;
  if (!estado.manager || !ms.find((t) => t.nombre === estado.manager)) estado.manager = ms[0].nombre;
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
    <div class="scroll"><table class="tabla"><thead><tr><th>Jugador</th><th class="ocultar-movil">Equipo</th><th class="num ocultar-movil">Precio</th>
    ${js.map((r) => `<th class="num">J${r}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
    ${filas.map((f) => `<tr><td><b>${esc(f.j.nombre)}</b>${chipEstado(f.j)}<div class="sub">${esc(f.j.posicion || "")}</div></td>
      <td class="ocultar-movil">${esc(f.j.equipo_nombre || "")}<div class="sub">${esc(f.j.division || "")}</div></td>
      <td class="num ocultar-movil">${k((f.j.coste || 0) / 1000)}</td>
      ${js.map((r) => `<td class="num ${(f.p[r] || 0) < 0 ? "neg" : ""}">${f.p[r] === undefined ? "–" : num(f.p[r])}</td>`).join("")}
      <td class="num"><b>${num(f.tot)}</b></td></tr>`).join("")}</tbody></table></div>`;
}

function vistaJugadores() {
  const due = duenos();
  const divisiones = [...new Set(Object.values(D.jug).map((j) => j.division))].sort();
  const q = estado.busca.toLowerCase();
  const lista = Object.entries(D.jug)
    .filter(([pid, j]) => (!estado.division || j.division === estado.division) &&
      (!q || (j.nombre || "").toLowerCase().includes(q) || (j.equipo_nombre || "").toLowerCase().includes(q)))
    .map(([pid, j]) => { const p = D.pts[pid] || {}; const vs = Object.values(p); return { pid, j, tot: vs.reduce((a, b) => a + b, 0), pj: vs.length }; })
    .sort((a, b) => b.tot - a.tot).slice(0, 100);
  return `<div class="controles"><input id="busca" placeholder="Buscar jugador o equipo" value="${esc(estado.busca)}">
    <select id="selDivision"><option value="">Todas las divisiones</option>${divisiones.map((d) => `<option ${d === estado.division ? "selected" : ""}>${esc(d)}</option>`).join("")}</select></div>
    <div class="scroll"><table class="tabla"><thead><tr><th>Jugador</th><th class="ocultar-movil">Equipo</th><th class="num">Puntos</th>
    <th class="num ocultar-movil">Media</th><th class="num ocultar-movil">Precio</th><th>Dueño</th></tr></thead><tbody>
    ${lista.map((x) => `<tr><td><b>${esc(x.j.nombre)}</b>${chipEstado(x.j)}<div class="sub">${esc(x.j.posicion || "")}</div></td>
      <td class="ocultar-movil">${esc(x.j.equipo_nombre || "")}<div class="sub">${esc(x.j.division || "")}</div></td>
      <td class="num"><b>${num(x.tot)}</b></td><td class="num ocultar-movil">${x.pj ? num(x.tot / x.pj) : "–"}</td>
      <td class="num ocultar-movil">${k((x.j.coste || 0) / 1000)}</td><td>${due[x.pid] ? esc(due[x.pid]) : '<span class="sub">libre</span>'}</td></tr>`).join("")}
    </tbody></table></div><p class="sub">Se muestran los 100 mejores con el filtro actual.</p>`;
}

function pintar() {
  document.querySelectorAll("#pestanas button").forEach((b) => b.classList.toggle("activo", b.dataset.v === estado.vista));
  const v = { clasificacion: vistaClasificacion, jornadas: vistaJornadas, plantillas: vistaPlantillas, jugadores: vistaJugadores }[estado.vista];
  $("#vista").innerHTML = v();
  document.querySelectorAll("tr[data-m]").forEach((tr) => tr.addEventListener("click", () => { estado.manager = tr.dataset.m; estado.vista = "plantillas"; pintar(); }));
  const sj = $("#selJornada"); if (sj) sj.onchange = () => { estado.jornada = sj.value; pintar(); };
  const sm = $("#selManager"); if (sm) sm.onchange = () => { estado.manager = sm.value; pintar(); };
  const sd = $("#selDivision"); if (sd) sd.onchange = () => { estado.division = sd.value; pintar(); };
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
