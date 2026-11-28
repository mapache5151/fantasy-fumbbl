// Inicio (lista de ligas y "Mis ligas") y pestaña Superadmin (añadir ligas, torneos, consumo).
import { C, $, esc, fecha, aviso, api, LIGA } from "./cuenta.js";

const L = { ligas: null, estados: {}, uso: null, cargandoUso: false };

async function cargarLigas(forzar) {
  if (L.ligas && !forzar) return;
  try { L.ligas = (await api("ligas")).ligas; } catch (e) { L.ligas = []; aviso(e.message); }
  window.pintar();
}

function vistaLigas() {
  if (!L.ligas) { cargarLigas(); return `<p class="sub">Cargando…</p>`; }
  const mias = new Set((C.yo && C.yo.ligas) || []);
  const tarjeta = (l) => `<div class="tarjeta" style="${l.id === LIGA ? "border-color:var(--oro)" : ""}">
      <b style="font-size:16px">${esc(l.nombre)}</b>${l.id === LIGA ? ` <span class="chip abierta">viendo ahora</span>` : ""}
      <div class="sub">${l.n_managers || 0} managers · admin ${esc(l.admin_nick || "–")} · grupo FUMBBL ${esc(l.grupo_fumbbl || "–")}</div>
      <div class="fila"><a class="btn" href="?l=${encodeURIComponent(l.id)}" style="text-decoration:none">Entrar</a></div></div>`;
  const misLigas = L.ligas.filter((l) => mias.has(l.id));
  return `${misLigas.length ? `<div class="caja"><h3>Mis ligas</h3><div class="tarjetas">${misLigas.map(tarjeta).join("")}</div></div>` : ""}
    <div class="caja"><h3>Todas las ligas</h3>
    ${L.ligas.length ? `<div class="tarjetas">${L.ligas.map(tarjeta).join("")}</div>` : `<p class="sub">Todavía no hay ligas.</p>`}
    <p class="sub" style="margin-top:12px">¿Quieres tu liga de FUMBBL aquí? Escríbeme desde la pestaña Contacto.</p></div>`;
}

// ---------------- Superadmin ----------------
async function cargarEstado(id) {
  if (L.estados[id] !== undefined) return;
  L.estados[id] = null;
  try {
    const r = await fetch(`datos/${id}/estado.json?v=${Date.now()}`);
    L.estados[id] = r.ok ? await r.json() : false;
  } catch (e) { L.estados[id] = false; }
  window.pintar();
}
async function cargarUso() {
  if (L.cargandoUso) return;
  L.cargandoUso = true;
  try { L.uso = await api("uso"); } catch (e) { aviso(e.message); }
  L.cargandoUso = false;
  window.pintar();
}

function barra(v, lim) {
  const p = Math.min(100, Math.round((v / lim) * 100));
  const color = p >= 70 ? "var(--rojo)" : p >= 50 ? "#e0b23a" : "var(--verde)";
  return `<div style="background:#0f1622;border-radius:6px;height:12px;overflow:hidden;margin:4px 0"><div style="width:${p}%;height:100%;background:${color}"></div></div>
    <span class="sub">${v.toLocaleString("es-ES")} de ${lim.toLocaleString("es-ES")} (${p}%)</span>`;
}

function vistaSuperadmin() {
  if (!C.yo || !C.yo.superadmin) return `<div class="aviso">Solo el superadmin.</div>`;
  if (!L.ligas) { cargarLigas(); return `<p class="sub">Cargando…</p>`; }
  if (!L.uso) cargarUso();
  const hoy = L.uso && L.uso.dias[0];
  const lim = (L.uso && L.uso.limites) || { lecturas: 50000, escrituras: 20000, peticiones: 100000 };
  return `<div class="caja"><h3>Añadir una liga</h3>
      <p class="sub">El código es el número del grupo de FUMBBL (por ejemplo, en fumbbl.com/p/group?op=view&group=<b>13713</b>). En la siguiente importación de tu PC se cogerán los torneos del grupo que no estén terminados y se descargarán sus partidos.</p>
      <div class="fila"><input id="nuevoGrupo" type="number" placeholder="código del grupo" style="width:170px"><input id="nuevoNombre" placeholder="nombre de la liga" style="flex:1"><button class="btn" id="anadirLiga">Añadir</button></div></div>
    <div class="caja"><h3>Ligas</h3>${L.ligas.map((l) => {
      cargarEstado(l.id);
      const e = L.estados[l.id];
      const ex = new Set((l.torneos_excluidos || []).map(Number));
      return `<div style="border-bottom:1px solid var(--linea);padding:10px 0"><div class="fila"><b>${esc(l.nombre)}</b>
        <span class="sub">grupo ${esc(l.grupo_fumbbl)} · ${l.n_managers || 0} managers · admin ${esc(l.admin_nick || "–")}</span>
        <a class="btn sec" href="?l=${encodeURIComponent(l.id)}" style="text-decoration:none">Ver</a></div>
        ${e === null || e === undefined ? `<p class="sub">Cargando estado…</p>` : e === false ? `<p class="sub"><span class="chip abierta">pendiente de la próxima lectura</span> Ejecuta la importación en tu PC (o espera a la diaria).</p>`
          : `<p class="sub">Última lectura: ${fecha(e.actualizado.replace("Z", ":00Z"))} · ${e.partidos} partidos · ${e.jugadores} jugadores${e.ok === false ? ` · <span class="chip muerto">hubo errores</span>` : ""}</p>
            <div>${e.torneos.map((t) => `<div class="fila" style="margin:2px 0"><span>${esc(t.nombre)}</span> <span class="sub">${esc(t.estado || "")}</span>
              <button class="btn sec" style="padding:2px 8px;font-size:12px" data-torneo="${t.id}" data-liga="${esc(l.id)}" data-tacc="excluir_torneo">Quitar</button></div>`).join("")}
            ${[...ex].map((t) => `<div class="fila" style="margin:2px 0;opacity:.6"><span>Torneo ${t} (quitado)</span>
              <button class="btn sec" style="padding:2px 8px;font-size:12px" data-torneo="${t}" data-liga="${esc(l.id)}" data-tacc="incluir_torneo">Volver a añadir</button></div>`).join("")}</div>`}</div>`;
    }).join("") || `<p class="sub">No hay ligas.</p>`}</div>
    <div class="caja"><h3>Consumo de hoy (plan gratuito)</h3>
      ${!L.uso ? `<p class="sub">Cargando…</p>` : !hoy ? `<p class="sub">Todavía no hay datos de hoy.</p>` : `
        <p class="sub">El día de la cuota se reinicia a medianoche de California (9:00 en España). Al llegar al 70% de lecturas, el chat se congela hasta el día siguiente.</p>
        <div><b>Lecturas</b> (Firebase)${barra(hoy.lecturas, lim.lecturas)}</div>
        <div><b>Escrituras</b> (Firebase)${barra(hoy.escrituras, lim.escrituras)}</div>
        <div><b>Peticiones al servidor</b> (Cloudflare)${barra(hoy.peticiones, lim.peticiones)}</div>
        <h4 style="margin:14px 0 6px;color:var(--oro)">Por liga (hoy)</h4>
        ${Object.entries(hoy.liga || {}).sort((a, b) => (b[1].l || 0) - (a[1].l || 0)).map(([id, v]) => `<div class="sub">${esc(id === "_general" ? "general (cuentas, ligas, uso)" : id)}: ${(v.l || 0).toLocaleString("es-ES")} lecturas · ${(v.e || 0).toLocaleString("es-ES")} escrituras</div>`).join("")}
        <h4 style="margin:14px 0 6px;color:var(--oro)">Últimos días</h4>
        ${L.uso.dias.map((d) => `<div class="sub">${esc(d.dia)}: ${d.lecturas.toLocaleString("es-ES")} lecturas · ${d.escrituras.toLocaleString("es-ES")} escrituras · ${d.peticiones.toLocaleString("es-ES")} peticiones</div>`).join("")}`}
      <div class="fila"><button class="btn sec" id="recargarUso">Actualizar</button></div></div>`;
}

window.trasPintarLigas = () => {
  const al = $("#anadirLiga");
  if (al) al.onclick = async () => {
    const grupo = $("#nuevoGrupo").value, nombre = $("#nuevoNombre").value;
    al.disabled = true;
    try {
      const r = await api("superadmin", { accion: "crear_liga", grupo, nombre });
      aviso(`Liga creada (${r.id}). Se importará en la próxima lectura de tu PC.`);
      await cargarLigas(true);
    } catch (e) { aviso(e.message); al.disabled = false; }
  };
  document.querySelectorAll("[data-torneo]").forEach((b) => (b.onclick = async () => {
    const quitar = b.dataset.tacc === "excluir_torneo";
    if (quitar && !confirm("¿Quitar este torneo de la liga? Sus partidos dejarán de contar desde la próxima importación.")) return;
    try {
      await api("superadmin", { accion: b.dataset.tacc, liga: b.dataset.liga, torneo: b.dataset.torneo });
      aviso("Hecho. Se aplica en la próxima importación."); await cargarLigas(true);
    } catch (e) { aviso(e.message); }
  }));
  const ru = $("#recargarUso"); if (ru) ru.onclick = () => { L.uso = null; cargarUso(); };
};

window.VISTAS = Object.assign(window.VISTAS || {}, { ligas: vistaLigas, superadmin: vistaSuperadmin });
