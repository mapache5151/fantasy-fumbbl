// Mi equipo (convocados, venta rapida, blindaje, ofertas), Mercado (subasta, plantillas rivales, clausulas, ofertas) y Chat.
import { C, $, esc, fecha, aviso, api, LIGA, miMiembro } from "./cuenta.js";

const M = { datos: null, cargando: false, rival: null, oferta: null, chat: [], chatDesde: null, chatTimer: null };
const k = (v) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + "k");
const J = () => window.D.jug || {};
const nombreJ = (pid) => (J()[pid] ? J()[pid].nombre : pid);
const precio = (pid) => ((J()[pid] && J()[pid].coste) || 0) / 1000;
const ptsJ = (pid) => Object.values((window.D.pts || {})[pid] || {}).reduce((a, b) => a + b, 0);
const ahora = () => new Date().toISOString();
const restante = (iso) => {
  const s = Math.max(0, (new Date(iso) - Date.now()) / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};
const nickDe = (uid) => { const m = C.miembros.find((x) => x.uid === uid); return m ? m.nick : "?"; };

async function cargar(forzar) {
  if (M.cargando || (M.datos && !forzar)) return;
  M.cargando = true;
  try { M.datos = await api("mercado?l=" + LIGA); } catch (e) { aviso(e.message); }
  M.cargando = false;
  window.pintar();
}

function filaJugador(pid, extra = "") {
  const j = J()[pid] || { nombre: pid };
  return `${window.iconoJugador ? window.iconoJugador(j, 36) : ""}<b>${esc(j.nombre)}</b>${window.chipEstado ? window.chipEstado(j) : ""} <span class="sub">${esc(j.posicion || "")} · ${esc(j.equipo_nombre || "")}${j.entrenador ? ` · entrenador <b>${esc(j.entrenador)}</b>` : ""}</span>${window.statsJugador ? window.statsJugador(j, pid) : ""}
    <div class="sub">Precio ${k(precio(pid))} · ${Math.round(ptsJ(pid) * 10) / 10} puntos${extra}</div>`;
}

// jugador en una linea: icono, nombre, posicion y precio
function mini(pid) {
  const j = J()[pid] || { nombre: pid };
  return `<div class="mini">${window.iconoJugador ? window.iconoJugador(j, 26) : ""}<b>${esc(j.nombre)}</b> <span class="sub">${esc(j.posicion || "")} · ${k(precio(pid))}</span></div>`;
}

// dos columnas: lo que da cada uno
function cajaOferta(tituloA, jugA, dineroA, tituloB, jugB, dineroB) {
  const lado = (t, js, d) => `<div class="lado"><h4>${esc(t)}</h4>${js.map(mini).join("")}${d > 0 ? `<div class="mini"><b>+ ${k(d)}</b></div>` : ""}${!js.length && !(d > 0) ? `<span class="sub">nada</span>` : ""}</div>`;
  return `<div class="oferta">${lado(tituloA, jugA, dineroA)}<div class="flecha">⇄</div>${lado(tituloB, jugB, dineroB)}</div>`;
}

function proteccionTxt(p) {
  if (!p) return "";
  const t = [];
  if (p.protegido_hasta && p.protegido_hasta > ahora()) t.push(`protegido frente a cláusulas y traspasos ${restante(p.protegido_hasta)}`);
  if (p.revancha_hasta && p.revancha_hasta > ahora()) t.push(`protegido frente a traspasos y a la cláusula de ${esc(nickDe(p.revancha_uid))} ${restante(p.revancha_hasta)}`);
  return t.length ? ` · <span class="chip abierta">${t.join(" · ")}</span>` : "";
}

// ---------------- Mi equipo ----------------
const jornadasLiga = () => ((window.D.clas && window.D.clas.jornadas) || []).map((j) => ({ ...j, cerrada: j.cerrada || !!((C.liga && C.liga.cierres) || {})[j.n],
  cancelada: j.cancelada || !!((C.liga && C.liga.canceladas) || {})[j.n] }));

// convocatoria vigente para una jornada: la suya, o la de la jornada anterior mas cercana
function convocatoria(pl, n) {
  const conv = pl.convocatorias || {};
  const previas = Object.keys(conv).map(Number).filter((x) => x <= n).sort((a, b) => b - a);
  return new Set(previas.length ? conv[previas[0]] : pl.convocados || []);
}

function vistaMiEquipo() {
  if (!M.datos) { cargar(); return `<p class="sub">Cargando…</p>`; }
  const yo = M.datos.yo;
  if (!yo) return `<div class="aviso">No estás dentro de esta liga.</div>`;
  const js = jornadasLiga();
  if (!M.jornada) M.jornada = M.datos.jornada_actual || (js.length ? js[js.length - 1].n : 1);
  const jor = js.find((j) => j.n === M.jornada) || { n: M.jornada, cerrada: false };
  const conv = convocatoria(yo.plantilla, jor.n);
  const jug = (yo.plantilla.jugadores || []).slice().sort((a, b) => precio(b) - precio(a));
  const jugado = new Set();
  for (const p of Object.values(window.D.partidos || {})) if (Number(p.ronda) === jor.n) for (const pid of Object.keys(p.detalle || {})) jugado.add(pid);
  const yoClas = ((window.D.clas && window.D.clas.managers) || []).find((x) => x.nombre === yo.nick) || {};
  const ptsJor = (yoClas.por_jornada || {})[jor.n];
  const puntuaron = new Set((yoClas.puntuaron || {})[jor.n] || []);
  const pj = (pid) => (((window.D.pts || {})[pid] || {})[jor.n]);
  const ofertas = yo.ofertas || [];
  const pendientes = ofertas.filter((o) => o.estado === "pendiente"), historial = ofertas.filter((o) => o.estado !== "pendiente");
  return `<div class="caja"><h3>${esc(yo.nick)}</h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 10px">
      <div style="background:var(--fondo);border:1px solid var(--linea);border-radius:10px;padding:8px 14px;min-width:130px">
        <div class="sub">Disponible</div><div style="font-size:20px;font-weight:700;color:${yo.disponible - (yo.comprometido || 0) < 0 ? "var(--rojo)" : "var(--verde)"}">${k(r1(yo.disponible - (yo.comprometido || 0)))}</div></div>
      <div style="background:var(--fondo);border:1px solid var(--linea);border-radius:10px;padding:8px 14px;min-width:130px">
        <div class="sub">Pujado</div><div style="font-size:20px;font-weight:700;color:var(--oro)">${k(yo.comprometido || 0)}</div></div></div>
    <p class="sub">«Pujado» es el dinero de las subastas que vas ganando: queda reservado y no se puede usar en ofertas, cláusulas ni blindajes hasta que termine la subasta o te superen.</p>
    ${yo.disponible < 0 ? `<div class="aviso rojo">Estás en negativo: no puedes fichar ni pujar, puntúas a la mitad en la clasificación y no cobras primas hasta que vuelvas a positivo.</div>` : ""}</p>
    <div class="fila"><span>Convocatoria de la</span><select id="selJornadaConv">${js.map((j) => `<option value="${j.n}" ${j.n === jor.n ? "selected" : ""}>jornada ${j.n}${j.cancelada ? " (cancelada)" : j.cerrada ? " (terminada)" : j.n === M.datos.jornada_actual ? " (en juego)" : ""}</option>`).join("")}</select>
      ${jor.cerrada ? `<span class="chip cerrada">terminada · ${ptsJor === null || ptsJor === undefined ? "no participabas" : num(ptsJor) + " puntos"}</span>`
        : `<button class="btn" id="guardarConv">Guardar convocados</button> <span class="sub" id="cuentaConv">${[...conv].filter((p) => jug.includes(p)).length}/11</span>`}</div>
    <p class="sub">${jor.cerrada ? "Jornada terminada: los convocados están bloqueados. Se muestran los puntos de cada jugador en esa jornada."
      : `Marca como mucho 11 convocados para la jornada ${jor.n}. Si no haces convocatoria para una jornada, se usa la de la jornada anterior. Los jugadores que ya han jugado su partido de esta jornada no se pueden cambiar. Si te faltan convocados (vendido, robado o muerto), se completa solo con tu suplente de más valor. En amarillo, los lesionados que se pierden el partido de esta jornada: convocarlos no da puntos.`}</p></div>
    <div class="tarjetas">${jug.map((pid) => {
      const p = M.datos.propiedad[pid] || {};
      const esConv = conv.has(pid);
      const bloqueado = jor.cerrada || jugado.has(pid);
      const puntos = pj(pid);
      const lesion = (J()[pid] || {}).pierde_jornada === jor.n;   // se pierde el partido de esta jornada
      const color = lesion ? "#e0b23a" : esConv ? "var(--verde)" : "var(--rojo)";
      return `<div class="tarjeta" data-lesion="${lesion ? 1 : ""}" style="border-left:5px solid ${color}">
        <label class="fila" style="margin:0"><input type="checkbox" data-conv="${esc(pid)}" ${esConv ? "checked" : ""} ${bloqueado ? "disabled" : ""}>
        <span style="color:${color};font-weight:700">${lesion ? `Lesionado: se pierde la jornada ${jor.n}${esConv ? " (convocado)" : ""}` : esConv ? "Convocado" : "No convocado"}</span>
        ${jor.cerrada || jugado.has(pid) ? `<span class="sub">${puntos === undefined ? "no jugó" : `${num(puntos)} pts`}${jor.cerrada && puntuaron.has(pid) ? " · contó" : ""}</span>` : ""}</label>
        ${filaJugador(pid, ` · cláusula ${k(p.clausula)}${proteccionTxt(p)}`)}
        ${p.venta ? `<div class="fila"><span class="chip abierta">En venta por ${k(p.venta.precio)}</span><button class="btn sec" data-quitarventa="${esc(pid)}">Quitar de la venta</button></div>` : ""}
        <div class="fila">${((p.protegido_hasta > ahora() && p.origen !== "subasta") || p.revancha_hasta > ahora()) ? "" : `<button class="btn sec" data-vender="${esc(pid)}">Venta rápida ${k(ventaRapida(pid))}</button>`}
        ${!p.venta && !(p.protegido_hasta > ahora()) && !(p.revancha_hasta > ahora()) ? `<button class="btn sec" data-ponerventa="${esc(pid)}">Poner en venta</button>` : ""}
        <input class="corto" type="number" min="1" placeholder="k" data-blinda-k="${esc(pid)}"><button class="btn sec" data-blindar="${esc(pid)}">Blindar</button></div></div>`;
    }).join("") || `<p class="sub">No tienes jugadores.</p>`}</div>
    ${(yo.cementerio || []).length ? `<div class="caja" style="margin-top:14px"><h3>⚰ Cementerio</h3>
      ${yo.cementerio.map((c) => `<div class="fila" style="opacity:.75">${mini(c.pid)}<span class="sub">murió jugando para ti · ${Math.round(ptsJ(c.pid) * 10) / 10} puntos en total · ${fecha(c.fecha)}</span></div>`).join("")}</div>` : ""}
    <div class="caja" style="margin-top:14px"><h3>Ofertas pendientes</h3>${pendientes.length ? pendientes.map(pintaOferta).join("")
      : `<p class="sub">No tienes ofertas pendientes. Puedes hacer una desde la pestaña Mercado, en «Plantillas rivales».</p>`}
      ${historial.length ? `<details style="margin-top:10px"><summary><b>Historial de ofertas</b> <span class="sub">(${historial.length})</span></summary>${historial.map(pintaOferta).join("")}</details>` : ""}</div>`;
}

const ESTADO_OFERTA = { aceptada: "✅ aceptada", rechazada: "❌ rechazada", cancelada: "cancelada", anulada: "⚠ anulada", contraofertada: "↩ contraofertada" };
const burbuja = (quien, t) => (t ? `<div class="sub" style="margin:4px 0;padding:6px 10px;border-left:3px solid var(--oro, #c8962e);background:rgba(255,255,255,.04)">💬 <b>${esc(quien)}:</b> «${esc(t)}»</div>` : "");
function pintaOferta(o) {
  const mia = o.de === C.user.uid;
      const yoDoy = mia ? o.doy : o.pido, yoRecibo = mia ? o.pido : o.doy;
      const yoPago = mia ? Math.max(o.dinero, 0) : Math.max(-o.dinero, 0), elPaga = mia ? Math.max(-o.dinero, 0) : Math.max(o.dinero, 0);
      const otro = mia ? o.para_nick : o.de_nick;
      return `<div style="border-bottom:1px solid var(--linea);padding:10px 0">
        <div class="fila"><b>${o.contraoferta_de ? (mia ? "Tu contraoferta a " + esc(otro) : "Contraoferta de " + esc(otro)) : (mia ? "Tu oferta a " + esc(otro) : "Oferta de " + esc(otro))}</b> <span class="sub">${fecha(o.fecha)} · ${esc(ESTADO_OFERTA[o.estado] || o.estado)}${o.respondida && o.estado !== "pendiente" ? " el " + fecha(o.respondida) : ""}${o.motivo ? " · " + esc(o.motivo) : ""}</span></div>
        ${burbuja(o.de_nick, o.mensaje)}
        ${cajaOferta("Tú das", yoDoy, yoPago, "Tú recibes", yoRecibo, elPaga)}
        ${burbuja(o.para_nick, o.respuesta_mensaje)}
        ${o.estado === "pendiente" ? (mia ? `<div class="fila"><button class="btn sec" data-oferta="${o._id}" data-resp="cancelar">Cancelar oferta</button></div>`
          : `<textarea data-msj="${o._id}" maxlength="300" rows="2" placeholder="Mensaje (opcional)" style="width:100%;margin-top:6px;font:inherit"></textarea>
            <div class="fila"><button class="btn" data-oferta="${o._id}" data-resp="aceptar">Aceptar</button><button class="btn peligro" data-oferta="${o._id}" data-resp="rechazar">Rechazar</button>
            <button class="btn sec" data-contra="${o._id}">Contraoferta</button></div>`) : ""}</div>`;
}

// ---------------- Mercado ----------------
function vistaMercado() {
  if (!M.datos) { cargar(); return `<p class="sub">Cargando…</p>`; }
  const d = M.datos, yo = d.yo;
  const rivales = C.miembros.filter((m) => m.estado === "aprobado" && (!C.user || m.uid !== C.user.uid));
  if (!M.rival && rivales.length) M.rival = rivales[0].uid;
  const deRival = Object.entries(d.propiedad).filter(([, p]) => p.uid === M.rival).map(([pid]) => pid).sort((a, b) => precio(b) - precio(a));
  const misJug = yo ? yo.plantilla.jugadores || [] : [];
  const mc = (C.liga && C.liga.ajustes && C.liga.ajustes.mercado) || {};
  const enVenta = Object.entries(d.propiedad).filter(([, p]) => p.venta).sort((a, b) => a[1].venta.precio - b[1].venta.precio);
  return `<div class="caja"><h3>En venta</h3>
    <p class="sub">Jugadores que sus dueños han puesto a la venta. Cualquiera puede comprarlos al momento por el precio indicado. Mientras no se venden, siguen jugando para su dueño.</p>
    <div class="tarjetas">${enVenta.map(([pid, p]) => {
      const mio = yo && p.uid === yo.uid;
      return `<div class="tarjeta">${filaJugador(pid)}
        <div class="sub">Lo vende <b>${esc(nickDe(p.uid))}</b> · <b style="color:var(--oro)">${k(p.venta.precio)}</b></div>
        ${mio ? `<div class="fila"><span class="sub">Es tuyo</span><button class="btn sec" data-quitarventa="${esc(pid)}">Quitar de la venta</button></div>`
          : yo ? `<div class="fila"><button class="btn" data-comprar="${esc(pid)}" data-precio="${p.venta.precio}">Comprar por ${k(p.venta.precio)}</button></div>` : ""}</div>`;
    }).join("") || `<p class="sub">Ahora mismo no hay jugadores en venta.</p>`}</div></div>
    <div class="caja" style="margin-top:14px"><h3>Subasta · ronda ${d.mercado.ronda || "-"}</h3>
    <p class="sub">Termina en ${d.mercado.fin_ronda ? restante(d.mercado.fin_ronda) : "-"}. Salida al ${mc.subasta_precio_salida_porcentaje || 85}% del precio; cada puja sube al menos un ${mc.subasta_subida_minima_porcentaje || 5}% (mínimo ${mc.subasta_subida_minima_k || 1}k).
    Si alguien puja en las últimas ${mc.subasta_prorroga_horas || 24}h, ese jugador se prorroga ${mc.subasta_prorroga_horas || 24}h más.${yo ? ` Tienes ${k(yo.disponible - yo.comprometido)} libres para pujar.` : ""}</p></div>
    <div class="tarjetas">${d.subastas.map((s) => {
      const minimo = s.puja ? Math.max(Math.round(s.puja * (1 + (mc.subasta_subida_minima_porcentaje || 5) / 100) * 10) / 10, s.puja + (mc.subasta_subida_minima_k || 1)) : s.salida;
      const gano = yo && s.pujador === yo.uid;
      return `<div class="tarjeta ${gano ? "gano" : ""}">${filaJugador(s.pid)}
        <div class="sub">Salida ${k(s.salida)} · ${s.puja ? `puja ${k(s.puja)} de <b>${esc(s.pujador_nick)}</b>` : "sin pujas"} · quedan ${restante(s.fin)}${s.fin > d.mercado.fin_ronda ? " (prórroga)" : ""}</div>
        ${yo && !gano ? `<div class="fila"><input class="corto" type="number" step="0.5" min="${minimo}" value="${Math.ceil(minimo)}" data-puja-k="${esc(s.pid)}"><button class="btn" data-pujar="${esc(s.pid)}">Pujar</button></div>` : gano ? `<div class="sub"><b>Vas ganando</b></div>` : ""}</div>`;
    }).join("") || `<p class="sub">No hay jugadores en subasta.</p>`}</div>
    ${yo ? `<div class="caja" style="margin-top:14px"><h3>Plantillas rivales</h3>
      <div class="fila"><select id="selRival">${rivales.map((m) => `<option value="${esc(m.uid)}" ${m.uid === M.rival ? "selected" : ""}>${esc(m.nick)}</option>`).join("")}</select>
      ${d.primeras_semanas ? `<span class="sub">En las primeras semanas no se pueden pagar cláusulas.</span>` : ""}</div>
      ${deRival.map((pid) => {
        const p = d.propiedad[pid];
        const robable = !d.primeras_semanas && !(p.protegido_hasta > ahora()) && !(p.revancha_uid === yo.uid && p.revancha_hasta > ahora());
        return `<div class="fila" style="border-bottom:1px solid var(--linea);padding-bottom:8px"><div style="flex:1">${filaJugador(pid, ` · cláusula ${k(p.clausula)}${proteccionTxt(p)}`)}</div>
          <label class="sub"><input type="checkbox" data-pido="${esc(pid)}"> pedir en oferta</label>
          ${robable ? `<button class="btn peligro" data-clausula="${esc(pid)}">Pagar cláusula ${k(p.clausula)}</button>` : ""}</div>`;
      }).join("") || `<p class="sub">No tiene jugadores.</p>`}
      <h3 style="margin-top:16px">Hacer una oferta a ${esc(nickDe(M.rival))}</h3>
      <p class="sub">Marca arriba «pedir en oferta» en los jugadores suyos que quieres, y aquí «dar en oferta» en los tuyos que le das. Puedes añadir dinero en cualquiera de los dos sentidos.</p>
      <h3 style="margin-top:10px;font-size:14px">Tus jugadores</h3>
      ${misJug.slice().sort((a, b) => precio(b) - precio(a)).map((pid) => {
        const p = d.propiedad[pid] || {};
        const prot = p.protegido_hasta > ahora() || p.revancha_hasta > ahora();
        return `<div class="fila" style="border-bottom:1px solid var(--linea);padding-bottom:8px"><div style="flex:1">${filaJugador(pid, ` · cláusula ${k(p.clausula)}${proteccionTxt(p)}`)}</div>
          ${prot ? `<span class="sub">no se puede ofrecer</span>` : `<label class="sub"><input type="checkbox" data-doy="${esc(pid)}"> dar en oferta</label>`}</div>`;
      }).join("")}
      <div class="fila"><span>Dinero:</span><input type="number" step="0.5" min="0" id="ofertaDinero" placeholder="0" class="corto"> k
        <select id="ofertaQuienPaga"><option value="yo">lo pago yo</option><option value="el">lo paga ${esc(nickDe(M.rival))}</option></select></div>
      <div id="resumenOferta"></div>
      <textarea id="ofertaMensaje" maxlength="300" rows="2" placeholder="Mensaje para ${esc(nickDe(M.rival))} (opcional)" style="width:100%;margin-top:6px;font:inherit"></textarea>
      <div class="fila"><button class="btn" id="enviarOferta">Enviar oferta</button></div></div>` : ""}
    <div class="caja" style="margin-top:14px"><h3>Últimos movimientos</h3>
      ${d.movimientos.filter((m) => m.tipo !== "reparto").slice(0, 40).map((m) => `<div class="sub">${fecha(m.fecha)} · <b>${esc(nombreJ(m.pid))}</b>:
        ${{ subasta: `${esc(nickDe(m.a))} lo gana en subasta por ${k(m.precio)}`, venta: `${esc(nickDe(m.de))} lo vende rápido por ${k(m.precio)}`,
          clausula: `${esc(nickDe(m.a))} paga su cláusula (${k(m.precio)}) a ${esc(nickDe(m.de))}`, traspaso: `pasa de ${esc(nickDe(m.de))} a ${esc(nickDe(m.a))}`,
          intercambio: `intercambio: de ${esc(nickDe(m.de))} a ${esc(nickDe(m.a))}`, compra: `${esc(nickDe(m.a))} se lo compra a ${esc(nickDe(m.de))} por ${k(m.precio)}`,
          baja_despedido: `despedido en FUMBBL; ${esc(nickDe(m.de))} recupera ${k(m.precio)}`, baja_muerto: `muere jugando para ${esc(nickDe(m.de))}`, expulsion: `queda libre (expulsión de ${esc(nickDe(m.de))})` }[m.tipo] || esc(m.tipo.replace("_", " "))}
        ${m.anulado ? ` <span class="chip muerto">anulado</span>` : ""}</div>`).join("") || `<p class="sub">Todavía no hay movimientos.</p>`}</div>`;
}

// ---------------- Chat ----------------
async function cargarChat() {
  try {
    const r = await api("chat?l=" + LIGA + (M.chatDesde ? "&desde=" + encodeURIComponent(M.chatDesde) : ""));
    if (r.congelado) { M.congelado = r.congelado; if (M.chatTimer) { clearInterval(M.chatTimer); M.chatTimer = "parado"; } if (estado.vista === "chat") pintarChat(); return; }
    if (r.mensajes.length) {
      M.chat = M.chat.concat(r.mensajes).slice(-200);
      M.chatDesde = M.chat[M.chat.length - 1].fecha;
      if (estado.vista === "chat") pintarChat();
    }
  } catch (e) { /* sin conexion: se reintenta */ }
}
function pintarChat() {
  const caja = $("#chatCaja");
  if (!caja) return;
  const admin = C.yo && C.liga && (C.yo.superadmin || C.liga.admin_uid === C.user.uid || (C.liga.coadmins || []).includes(C.user.uid));
  if (M.congelado) { caja.innerHTML = `<div class="aviso rojo">${esc(M.congelado)}</div>`; return; }
  caja.innerHTML = M.chat.map((m) => `<div class="msg"><b>${esc(m.nick)}</b> <span class="sub">${fecha(m.fecha)}</span>
    ${admin ? `<button class="btn sec" style="padding:1px 6px;font-size:11px" data-borrarmsg="${esc(m._id)}">borrar</button>` : ""}<div>${esc(m.texto)}</div></div>`).join("") || `<p class="sub">Todavía no hay mensajes.</p>`;
  caja.scrollTop = caja.scrollHeight;
  caja.querySelectorAll("[data-borrarmsg]").forEach((b) => (b.onclick = async () => {
    if (!confirm("¿Borrar este mensaje? Quedará anotado en el historial.")) return;
    try { await api("admin", { liga: LIGA, accion: "borrar_mensaje", id: b.dataset.borrarmsg }); M.chat = M.chat.filter((x) => x._id !== b.dataset.borrarmsg); pintarChat(); }
    catch (e) { aviso(e.message); }
  }));
}
function vistaChat() {
  return `<div class="chat" id="chatCaja"><p class="sub">Cargando…</p></div>
    <div class="fila"><input id="chatTexto" maxlength="500" placeholder="Escribe un mensaje" style="flex:1"><button class="btn" id="chatEnviar">Enviar</button></div>`;
}

const r1 = (x) => Math.round(x * 10) / 10;

// ---------------- contraoferta: ventana para cambiar jugadores y dinero de una oferta recibida ----------------
function abrirContraoferta(id) {
  const o = ((M.datos.yo || {}).ofertas || []).find((x) => x._id === id);
  if (!o) return;
  const prop = M.datos.propiedad, yoUid = C.user.uid;
  const protegido = (pid) => { const p = prop[pid] || {}; return p.protegido_hasta > ahora() || p.revancha_hasta > ahora(); };
  const suyos = Object.keys(prop).filter((pid) => prop[pid].uid === o.de).sort((a, b) => precio(b) - precio(a));
  const mios = Object.keys(prop).filter((pid) => prop[pid].uid === yoUid).sort((a, b) => precio(b) - precio(a));
  // en la contraoferta das lo que te pedian y pides lo que te ofrecian; el dinero cambia de sentido
  const doy0 = new Set(o.pido), pido0 = new Set(o.doy);
  const fila = (pid, attr, marcado) => `<label class="fila" style="flex-wrap:nowrap;border-bottom:1px solid var(--linea);padding:4px 0;${protegido(pid) && !marcado ? "opacity:.5" : ""}">
    <input type="checkbox" ${attr}="${esc(pid)}" ${marcado ? "checked" : ""} ${protegido(pid) && !marcado ? "disabled" : ""}>${mini(pid)}${protegido(pid) ? `<span class="sub">protegido</span>` : ""}</label>`;
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="caja" style="max-width:760px;max-height:88vh;overflow-y:auto"><h3>Contraoferta a ${esc(o.de_nick)}</h3>
    <p class="sub">Cambia los jugadores o el dinero. La oferta original quedará en el historial como «contraofertada».</p>
    <div class="oferta" style="align-items:flex-start">
      <div class="lado"><h4>Tú das</h4>${mios.map((p) => fila(p, "data-cdoy", doy0.has(p))).join("") || `<span class="sub">nada</span>`}</div>
      <div class="flecha">⇄</div>
      <div class="lado"><h4>Pides a ${esc(o.de_nick)}</h4>${suyos.map((p) => fila(p, "data-cpido", pido0.has(p))).join("") || `<span class="sub">nada</span>`}</div></div>
    <div class="fila" style="margin-top:8px"><span>Dinero:</span><input type="number" step="0.5" min="0" id="contraDinero" class="corto" value="${Math.abs(o.dinero) || ""}" placeholder="0"> k
      <select id="contraPaga"><option value="yo" ${o.dinero < 0 ? "selected" : ""}>lo pago yo</option><option value="el" ${o.dinero > 0 ? "selected" : ""}>lo paga ${esc(o.de_nick)}</option></select></div>
    <textarea id="contraMensaje" maxlength="300" rows="2" placeholder="Mensaje para ${esc(o.de_nick)} (opcional)" style="width:100%;margin-top:6px;font:inherit"></textarea>
    <div class="fila"><button class="btn" id="contraEnviar">Enviar contraoferta</button><button class="btn sec" data-cerrar>Cerrar</button></div></div>`;
  m.onclick = (e) => { if (e.target === m || e.target.dataset.cerrar !== undefined) m.remove(); };
  document.body.appendChild(m);
  m.querySelector("#contraEnviar").onclick = () => {
    const doy = [...m.querySelectorAll("[data-cdoy]:checked")].map((c) => c.dataset.cdoy);
    const pido = [...m.querySelectorAll("[data-cpido]:checked")].map((c) => c.dataset.cpido);
    const cant = Math.abs(Number(m.querySelector("#contraDinero").value) || 0);
    const dinero = m.querySelector("#contraPaga").value === "yo" ? cant : -cant;
    if (!doy.length && !pido.length) return aviso("Marca algún jugador");
    if (!doy.length && !(dinero > 0)) return aviso("Tienes que ofrecer algo a cambio: algún jugador o dinero que pagues tú");
    if (!pido.length && !(dinero < 0)) return aviso(`Tienes que pedir algo a ${o.de_nick}: algún jugador o dinero que pague él`);
    m.remove();
    hacer("oferta", { id: o._id, respuesta: "contraofertar", doy, pido, dinero, mensaje: m.querySelector("#contraMensaje").value }, () => "Contraoferta enviada");
  };
}

// ---------------- enganches ----------------
async function hacer(ruta, cuerpo, ok) {
  try { const r = await api(ruta, { liga: LIGA, ...cuerpo }); aviso(ok(r)); await cargar(true); }
  catch (e) { aviso(e.message); }
}

const ventaRapida = (pid) => Math.round(precio(pid) * Number(((C.liga && C.liga.ajustes && C.liga.ajustes.mercado) || {}).venta_rapida_porcentaje || 80) / 100 * 10) / 10;

// describe una oferta en una linea (para avisar de que se anularia)
function descOferta(o) {
  const yo = C.user && C.user.uid;
  const da = [...o.doy.map(nombreJ), ...(o.dinero > 0 ? [k(o.dinero)] : [])].join(" + ") || "nada";
  const pide = [...o.pido.map(nombreJ), ...(o.dinero < 0 ? [k(-o.dinero)] : [])].join(" + ") || "nada";
  return o.de === yo ? `Tu oferta a ${o.para_nick}: das ${da} por ${pide}` : `Oferta de ${o.de_nick}: te da ${da} por ${pide}`;
}

// Antes de hacer la accion pregunta al servidor si anularia alguna oferta tuya; si es asi, lo dice y pide confirmar
async function hacerConfirmando(ruta, cuerpo, pregunta, ok) {
  let sim;
  try { sim = await api(ruta, { liga: LIGA, ...cuerpo, simular: true }); } catch (e) { return aviso(e.message); }
  const lista = (sim && sim.anularia) || [];
  if (!pregunta && !lista.length) return hacer(ruta, cuerpo, ok);
  const txt = (pregunta || "¿Seguro?") + (lista.length ? `\n\n⚠ Esto anulará ${lista.length === 1 ? "esta oferta" : `estas ${lista.length} ofertas`}:\n`
    + lista.map((o) => `• ${descOferta(o)}\n   (${o.motivo})`).join("\n") : "");
  if (confirm(txt)) hacer(ruta, cuerpo, ok);
}

window.trasPintarMercado = () => {
  // Mi equipo
  const sj = $("#selJornadaConv"); if (sj) sj.onchange = () => { M.jornada = Number(sj.value); window.pintar(); };
  document.querySelectorAll("[data-conv]").forEach((c) => (c.onchange = () => {
    const t = c.closest(".tarjeta"), s = t.querySelector("label span");
    if (t.dataset.lesion) s.textContent = `Lesionado: se pierde la jornada ${M.jornada}${c.checked ? " (convocado)" : ""}`;
    else {
      t.style.borderLeftColor = c.checked ? "var(--verde)" : "var(--rojo)";
      s.textContent = c.checked ? "Convocado" : "No convocado"; s.style.color = c.checked ? "var(--verde)" : "var(--rojo)";
    }
    const cc = $("#cuentaConv"); if (cc) cc.textContent = document.querySelectorAll("[data-conv]:checked").length + "/11";
  }));
  const g = $("#guardarConv");
  if (g) g.onclick = () => {
    const conv = [...document.querySelectorAll("[data-conv]:checked")].map((c) => c.dataset.conv);
    if (conv.length > 11) return aviso("Como mucho 11 convocados");
    hacer("convocar", { jornada: M.jornada, convocados: conv }, (r) => `Convocados de la jornada ${r.jornada} guardados`);
  };
  document.querySelectorAll("[data-vender]").forEach((b) => (b.onclick = () => {
    const pid = b.dataset.vender;
    hacerConfirmando("vender", { pid }, `¿Vender a ${nombreJ(pid)} por ${k(ventaRapida(pid))}? Quedará libre y saldrá en alguna subasta.`, (r) => `Vendido por ${k(r.cobro)}`);
  }));
  document.querySelectorAll("[data-blindar]").forEach((b) => (b.onclick = () => {
    const pid = b.dataset.blindar;
    const v = Number(document.querySelector(`[data-blinda-k="${CSS.escape(pid)}"]`).value);
    if (!(v > 0)) return aviso("Escribe cuánto quieres invertir");
    hacerConfirmando("blindar", { pid, k: v }, `¿Invertir ${v}k en blindar a ${nombreJ(pid)}?`, (r) => `Cláusula nueva: ${k(r.clausula)}`);
  }));
  document.querySelectorAll("[data-oferta]").forEach((b) => (b.onclick = () => {
    const txt = { aceptar: "¿Aceptar la oferta?", rechazar: "¿Rechazar la oferta?", cancelar: "¿Cancelar tu oferta?" }[b.dataset.resp];
    const caja = document.querySelector(`[data-msj="${CSS.escape(b.dataset.oferta)}"]`);
    const cuerpo = { id: b.dataset.oferta, respuesta: b.dataset.resp, mensaje: caja ? caja.value : "" };
    if (b.dataset.resp === "aceptar") hacerConfirmando("oferta", cuerpo, txt, () => "Hecho");
    else if (confirm(txt)) hacer("oferta", cuerpo, () => "Hecho");
  }));
  // venta publica
  document.querySelectorAll("[data-ponerventa]").forEach((b) => (b.onclick = () => {
    const pid = b.dataset.ponerventa, minimo = ventaRapida(pid);
    const v = prompt(`¿Por cuánto pones a ${nombreJ(pid)} en venta? Mínimo ${minimo}k (lo que te darían por la venta rápida). Mientras no se venda, sigue jugando para ti.`, String(Math.ceil(precio(pid))));
    if (v === null) return;
    const n = Number(String(v).replace(",", "."));
    if (!(n >= minimo)) return aviso(`El precio mínimo es ${minimo}k`);
    hacer("poner_venta", { pid, precio: n }, () => "Jugador puesto en venta");
  }));
  document.querySelectorAll("[data-quitarventa]").forEach((b) => (b.onclick = () => {
    if (confirm(`¿Quitar a ${nombreJ(b.dataset.quitarventa)} de la venta?`)) hacer("poner_venta", { pid: b.dataset.quitarventa, quitar: true }, () => "Ya no está en venta");
  }));
  document.querySelectorAll("[data-comprar]").forEach((b) => (b.onclick = () => {
    const pid = b.dataset.comprar, pr = Number(b.dataset.precio);
    hacerConfirmando("comprar", { pid, precio: pr }, `¿Comprar a ${nombreJ(pid)} por ${k(pr)}? Pasará a ser tuyo al momento.`, (r) => `Fichado por ${k(r.precio)}`);
  }));
  document.querySelectorAll("[data-contra]").forEach((b) => (b.onclick = () => abrirContraoferta(b.dataset.contra)));
  // Mercado
  document.querySelectorAll("[data-pujar]").forEach((b) => (b.onclick = () => {
    const pid = b.dataset.pujar;
    const v = Number(document.querySelector(`[data-puja-k="${CSS.escape(pid)}"]`).value);
    hacerConfirmando("pujar", { pid, cantidad: v }, null, (r) => (r.prorroga ? "Puja hecha. Se prorroga 24h" : "Puja hecha"));
  }));
  document.querySelectorAll("[data-clausula]").forEach((b) => (b.onclick = () => {
    const pid = b.dataset.clausula;
    const p = M.datos.propiedad[pid];
    hacerConfirmando("clausula", { pid }, `¿Pagar la cláusula de ${nombreJ(pid)}: ${k(p.clausula)}? El jugador pasará a ser tuyo ya.`, (r) => `Fichado por ${k(r.precio)}`);
  }));
  const sr = $("#selRival"); if (sr) sr.onchange = () => { M.rival = sr.value; window.pintar(); };
  const eo = $("#enviarOferta");
  const leerOferta = () => {
    const doy = [...document.querySelectorAll("[data-doy]:checked")].map((c) => c.dataset.doy);
    const pido = [...document.querySelectorAll("[data-pido]:checked")].map((c) => c.dataset.pido);
    const cant = Math.abs(Number($("#ofertaDinero").value) || 0);
    const dinero = $("#ofertaQuienPaga").value === "yo" ? cant : -cant;
    return { doy, pido, dinero };
  };
  const resumen = () => {
    const o = leerOferta();
    const r = $("#resumenOferta");
    if (r) r.innerHTML = o.doy.length || o.pido.length || o.dinero ? `<p class="sub" style="margin:10px 0 4px">Así quedaría la oferta:</p>`
      + cajaOferta("Tú das", o.doy, Math.max(o.dinero, 0), `Tú recibes de ${nickDe(M.rival)}`, o.pido, Math.max(-o.dinero, 0)) : "";
  };
  if (eo) {
    document.querySelectorAll("[data-doy],[data-pido],#ofertaQuienPaga").forEach((c) => (c.onchange = resumen));
    $("#ofertaDinero").oninput = resumen;
    resumen();
    eo.onclick = () => {
      const o = leerOferta();
      if (!o.doy.length && !o.pido.length) return aviso("Marca algún jugador");
      if (!o.doy.length && !(o.dinero > 0)) return aviso("Tienes que ofrecer algo a cambio: algún jugador o dinero que pagues tú");
      if (!o.pido.length && !(o.dinero < 0)) return aviso(`Tienes que pedir algo a ${nickDe(M.rival)}: algún jugador o dinero que pague él`);
      if (confirm(`¿Enviar la oferta a ${nickDe(M.rival)}?`)) hacer("ofertar", { para: M.rival, ...o, mensaje: ($("#ofertaMensaje") || {}).value || "" }, () => "Oferta enviada");
    };
  }
  // Chat
  const ce = $("#chatEnviar");
  if (ce) {
    pintarChat();
    if (!M.chatTimer) { cargarChat(); M.chatTimer = setInterval(() => { if (estado.vista === "chat" && !document.hidden) cargarChat(); }, 15000); }
    const enviar = async () => {
      const t = $("#chatTexto");
      if (!t.value.trim()) return;
      try { await api("chat", { liga: LIGA, texto: t.value }); t.value = ""; await cargarChat(); } catch (e) { aviso(e.message); }
    };
    ce.onclick = enviar;
    $("#chatTexto").onkeydown = (e) => { if (e.key === "Enter") enviar(); };
  }
};

// los partidos hacen falta para saber quien ha jugado ya esta jornada
fetch(`datos/${LIGA}/partidos.json?v=` + Date.now()).then((r) => (r.ok ? r.json() : {})).then((p) => { window.D.partidos = p; });

window.VISTAS = Object.assign(window.VISTAS || {}, { mi_equipo: vistaMiEquipo, mercado: vistaMercado, chat: vistaChat });
