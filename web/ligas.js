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
  const porId = Object.fromEntries(L.ligas.map((l) => [l.id, l]));
  const tarjeta = (l) => `<div class="tarjeta" style="${l.id === LIGA ? "border-color:var(--oro)" : ""}${l.archivada ? ";opacity:.8" : ""}">
      <b style="font-size:16px">${esc(l.nombre)}</b>${l.id === LIGA ? ` <span class="chip abierta">viendo ahora</span>` : ""}${l.archivada ? ` <span class="chip cerrada">temporada terminada</span>` : ""}
      <div class="sub">${l.n_managers || 0} managers · admin ${esc(l.admin_nick || "–")} · grupo FUMBBL ${esc(l.grupo_fumbbl || "–")}</div>
      ${l.temporada_anterior && porId[l.temporada_anterior] ? `<div class="sub">Temporada anterior: ${esc(porId[l.temporada_anterior].nombre)}</div>` : ""}
      <div class="fila"><a class="btn ${l.archivada ? "sec" : ""}" href="?l=${encodeURIComponent(l.id)}" style="text-decoration:none">${l.archivada ? "Consultar" : "Entrar"}</a>
      ${l.archivada && l.temporada_siguiente && porId[l.temporada_siguiente] ? `<a class="btn" href="?l=${encodeURIComponent(l.temporada_siguiente)}" style="text-decoration:none">Ir a ${esc(porId[l.temporada_siguiente].nombre)}</a>` : ""}</div></div>`;
  const activas = L.ligas.filter((l) => !l.archivada), viejas = L.ligas.filter((l) => l.archivada);
  const misLigas = activas.filter((l) => mias.has(l.id));
  return `${misLigas.length ? `<div class="caja"><h3>Mis ligas</h3><div class="tarjetas">${misLigas.map(tarjeta).join("")}</div></div>` : ""}
    <div class="caja"><h3>Todas las ligas</h3>
    ${activas.length ? `<div class="tarjetas">${activas.map(tarjeta).join("")}</div>` : `<p class="sub">Todavía no hay ligas.</p>`}
    ${viejas.length ? `<h3 style="margin-top:16px">Temporadas terminadas</h3><div class="tarjetas">${viejas.map(tarjeta).join("")}</div>` : ""}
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
  try { L.uso = await api("uso"); } catch (e) { L.uso = { error: e.message, dias: [] }; }   // no se reintenta en bucle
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
  if (!C.yo || !C.yo.superadmin) return `<div class="aviso">Solo mapache515.</div>`;
  if (!L.ligas) { cargarLigas(); return `<p class="sub">Cargando…</p>`; }
  if (!L.uso) cargarUso();
  const diaHoy = new Date().toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }).slice(0, 10);
  const hoy = L.uso && L.uso.dias && L.uso.dias.find((d) => d.dia === diaHoy);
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
        <a class="btn sec" href="?l=${encodeURIComponent(l.id)}" style="text-decoration:none">Ver</a>
        ${l.archivada ? `<span class="chip cerrada">temporada terminada</span>` : `<button class="btn sec" data-nueva="${esc(l.id)}" data-nombre="${esc(l.nombre)}">Nueva temporada</button>`}</div>
        ${e === null || e === undefined ? `<p class="sub">Cargando estado…</p>` : e === false ? `<p class="sub"><span class="chip abierta">pendiente de la próxima lectura</span> Ejecuta la importación en tu PC (o espera a la diaria).</p>`
          : `<p class="sub">Última lectura: ${fecha(e.actualizado.replace("Z", ":00Z"))} · ${e.partidos} partidos · ${e.jugadores} jugadores${e.ok === false ? ` · <span class="chip muerto">hubo errores</span>` : ""}</p>
            <div>${e.torneos.filter((t) => !ex.has(Number(t.id))).map((t) => `<div class="fila" style="margin:2px 0"><span>${esc(t.nombre)}</span> <span class="sub">${esc(t.estado || "")}</span>
              <span class="sub">· ronda 1 = jornada</span><input type="number" min="1" max="99" value="${(l.desfases && l.desfases[t.id] !== undefined) ? l.desfases[t.id] + 1 : (t.desde || 1)}" data-desde="${t.id}" data-ldesde="${esc(l.id)}" style="width:58px;padding:2px 6px">
              <button class="btn sec" style="padding:2px 8px;font-size:12px" data-cambiadesde="${t.id}" data-liga="${esc(l.id)}">Cambiar</button>
              <button class="btn sec" style="padding:2px 8px;font-size:12px" data-torneo="${t.id}" data-liga="${esc(l.id)}" data-tacc="excluir_torneo">Quitar</button></div>`).join("")}
            ${[...ex].map((t) => `<div class="fila" style="margin:2px 0;opacity:.6"><span>Torneo ${t} (quitado)</span>
              <button class="btn sec" style="padding:2px 8px;font-size:12px" data-torneo="${t}" data-liga="${esc(l.id)}" data-tacc="incluir_torneo">Volver a añadir</button></div>`).join("")}</div>`}</div>`;
    }).join("") || `<p class="sub">No hay ligas.</p>`}</div>
    <div class="caja"><h3>Consumo de hoy (plan gratuito)</h3>
      ${!L.uso ? `<p class="sub">Cargando…</p>` : L.uso.error ? `<p class="sub">No se pudo leer el consumo: ${esc(L.uso.error)} <button class="btn sec" id="recargarUso">Reintentar</button></p>` : !hoy ? `<p class="sub">Todavía no hay datos de hoy.</p>` : `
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
  document.querySelectorAll("[data-nueva]").forEach((b) => (b.onclick = async () => {
    const viejo = b.dataset.nombre;
    const sug = /\d{4}/.test(viejo) ? viejo.replace(/\d{4}/, (y) => String(Number(y) + 1)) : viejo + " (nueva temporada)";
    const nombre = prompt(`Nombre de la nueva temporada de ${viejo}:`, sug);
    if (!nombre) return;
    if (!confirm(`¿Empezar «${nombre}»?\n\n• ${viejo} queda terminada: se puede consultar, pero ya no se importa ni se puede fichar, pujar ni hacer ofertas.\n• ${nombre} es una liga nueva con el mismo grupo de FUMBBL, las mismas reglas y el mismo admin, pero sin managers ni dinero: todos tienen que volver a pedir unirse.\n• Los torneos de ${viejo} no entran en la nueva; se cogen los que estén en marcha en la próxima importación.\n\nNo se puede deshacer.`)) return;
    b.disabled = true;
    try {
      const r = await api("superadmin", { accion: "nueva_temporada", liga: b.dataset.nueva, nombre });
      aviso(`Nueva temporada creada (${r.id}). Se importará en la próxima lectura de tu PC.`); await cargarLigas(true);
    } catch (e) { aviso(e.message); b.disabled = false; }
  }));
  document.querySelectorAll("[data-cambiadesde]").forEach((b) => (b.onclick = async () => {
    const t = b.dataset.cambiadesde, lid = b.dataset.liga;
    const desde = document.querySelector(`[data-desde="${CSS.escape(t)}"][data-ldesde="${CSS.escape(lid)}"]`).value;
    if (!confirm(`¿La ronda 1 de este torneo será la jornada ${desde}? Sus partidos se recolocarán en la próxima importación.`)) return;
    try { await api("superadmin", { accion: "desfase_torneo", liga: lid, torneo: t, desde }); aviso("Hecho. Se aplica en la próxima importación."); await cargarLigas(true); }
    catch (e) { aviso(e.message); }
  }));
  const ru = $("#recargarUso"); if (ru) ru.onclick = () => { L.uso = null; cargarUso(); };
};

window.VISTAS = Object.assign(window.VISTAS || {}, { ligas: vistaLigas, superadmin: vistaSuperadmin });
