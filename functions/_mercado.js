// Mercado del fantasy: convocados, subasta, venta rapida, blindaje, clausulas, ofertas (traspasos e intercambios),
// anulaciones por muerte y chat. Todo el dinero va en k.
import { Fallo, db, estatico, ahoraIso, usoHoy, LIMITES } from "./_lib.js";
import { avisar } from "./_avisos.js";

const FICHABLES = new Set(["Regular", "Big Guy"]);
const DIA = 86400e3;
const r1 = (x) => Math.round(x * 10) / 10;
const sumarDias = (iso, d) => new Date(new Date(iso).getTime() + d * DIA).toISOString();

// fecha de FUMBBL (hora de Madrid, "2026-10-27T22:24") -> ISO UTC
export function utcDeMadrid(f) {
  if (!f) return "";
  const [d, h] = String(f).slice(0, 16).split("T");
  const [Y, M, D] = d.split("-").map(Number);
  const [hh, mm] = (h || "00:00").split(":").map(Number);
  // desfase de Madrid ese dia (1 en invierno, 2 en verano)
  const guess = Date.UTC(Y, M - 1, D, hh, mm);
  const madrid = new Date(guess).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" });
  const off = (Date.parse(madrid.replace(" ", "T") + "Z") - guess) / 3600e3;
  return new Date(guess - off * 3600e3).toISOString();
}

// ---------------- contexto de una liga ----------------
// datos del servidor (resumen que genera la importacion) cacheados durante la peticion
export async function datosServidor(context, lid) {
  context._srv = context._srv || {};
  if (context._srv[lid]) return context._srv[lid];
  const s = (await estatico(context, "servidor", lid)) || { jug: {}, muertes: {}, jugados: {}, equipos: {} };
  const J = {};
  for (const [pid, v] of Object.entries(s.jug || {})) J[pid] = { coste: v[0] * 1000, tipo: v[1], estado: v[2], equipo: v[3], nombre: v[4], equipo_nombre: v[5] };
  context._srv[lid] = { J, muertes: s.muertes || {}, jugados: s.jugados || {}, equipos: s.equipos || {} };
  return context._srv[lid];
}

export async function contexto(context, lid) {
  const { env } = context;
  if (context._ctx && context._ctx[lid]) { context._ctx[lid].liga = await db.leer(env, `ligas/${lid}`); return context._ctx[lid]; }
  const [liga, srv, clas] = await Promise.all([db.leer(env, `ligas/${lid}`), datosServidor(context, lid), estatico(context, "clasificacion", lid)]);
  if (!liga) throw new Fallo("Esa liga no existe", 404);
  const ingresos = {};
  for (const m of (clas && clas.origen === "web" && clas.managers) || []) ingresos[m.nombre] = Object.values(m.ingresos || {}).reduce((a, b) => a + b, 0);
  const X = { env, context, lid, liga, J: srv.J, muertes: srv.muertes, jugados: srv.jugados, clas: clas || {}, ingresos, aj: liga.ajustes || {} };
  X.precio = (pid) => r1(((X.J[pid] && X.J[pid].coste) || 0) / 1000);
  X.fichable = (pid) => X.J[pid] && FICHABLES.has(X.J[pid].tipo) && X.J[pid].estado === "activo";
  context._ctx = Object.assign(context._ctx || {}, { [lid]: X });
  return X;
}

const nomJ = (X, pid) => (X.J[pid] ? X.J[pid].nombre : pid);
const ruta = (X, r) => `ligas/${X.lid}/${r}`;

export function disponible(X, m) { return r1((m.saldo || 0) + (X.ingresos[m.nick] || 0)); }

export const ARCHIVADA = "Esta temporada ya ha terminado: la liga solo se puede consultar";
async function miembroActivo(X, uid) {
  if (X.liga.archivada) throw new Fallo(ARCHIVADA);
  const m = await db.leer(X.env, ruta(X, `miembros/${uid}`));
  if (!m || m.estado !== "aprobado") throw new Fallo("No estás dentro de esta liga", 403);
  return m;
}

function jornadaActual(X) {
  const cierres = X.liga.cierres || {};
  const js = (X.clas.jornadas || []).filter((j) => !(j.cerrada || cierres[j.n]));
  return js.length ? js[0].n : null;
}

function inicioTemporada(X) { return X.liga.inicio_temporada || X.liga.creada; }
function enPrimerasSemanas(X) {
  const dias = Number((X.aj.clausulas || {}).dias_sin_clausulas_al_inicio ?? 14);
  return Date.now() < new Date(inicioTemporada(X)).getTime() + dias * DIA;
}

const protegido = (p) => p && p.protegido_hasta && p.protegido_hasta > ahoraIso();
const sinRevancha = (p) => p && p.revancha_hasta && p.revancha_hasta > ahoraIso();
export function precioClausula(X, pid, p) {
  const c = X.aj.clausulas || {};
  return r1(X.precio(pid) * Number(c.multiplicador_precio || 1.5) + Number((p && p.blindaje) || 0));
}

// limites de plantilla: como mucho N del mismo equipo de FUMBBL y M de tu propio equipo
export function comprobarLimites(X, m, actuales, entran) {
  const p = X.aj.plantilla || {};
  const maxEq = Number(p.maximo_mismo_equipo || 3);
  const maxPropio = m.participa ? Number(p.maximo_de_tu_propio_equipo || 0) : Infinity;
  const cuenta = {};
  for (const pid of [...actuales, ...entran]) { const e = X.J[pid] && String(X.J[pid].equipo); if (e) cuenta[e] = (cuenta[e] || 0) + 1; }
  for (const pid of entran) {
    const e = X.J[pid] && String(X.J[pid].equipo);
    if (!e) continue;
    if (cuenta[e] > maxEq) return `No puedes tener más de ${maxEq} jugadores de ${X.J[pid].equipo_nombre}`;
    if (m.participa && e === String(m.equipo_fumbbl) && cuenta[e] > maxPropio) return maxPropio ? `No puedes tener más de ${maxPropio} jugadores de tu propio equipo` : "No puedes fichar jugadores de tu propio equipo";
  }
  return null;
}

function mov(X, datos) { return { poner: ruta(X, `movimientos/${db.nuevoId()}`), datos: { fecha: ahoraIso(), ...datos } }; }

// alineacion: se guarda cada cambio con su fecha (la importacion mira la que habia a la hora de cada partido)
function alineacion(X, uid, convocados, jornada = null) {
  return { poner: ruta(X, `alineaciones/${db.nuevoId()}`), datos: { uid, convocados, jornada, fecha: ahoraIso() } };
}

// plantilla sin ciertos jugadores (tambien los quita de las convocatorias de cada jornada)
function sinJugadores(pl, fuera, entran = []) {
  const f = new Set(fuera);
  const conv = {};
  for (const [n, l] of Object.entries((pl && pl.convocatorias) || {})) conv[n] = (l || []).filter((x) => !f.has(x));
  return { jugadores: ((pl && pl.jugadores) || []).filter((x) => !f.has(x)).concat(entran), convocados: ((pl && pl.convocados) || []).filter((x) => !f.has(x)), convocatorias: conv };
}

// ---------- propiedad: un solo documento por liga con el dueño de cada jugador ----------
// ligas/{lid}/resumen/propiedad = { p: { pid: { uid, desde, blindaje, protegido_hasta, revancha_uid, revancha_hasta, origen } } }
export async function leerMapa(env, lid) {
  const d = await db.leer(env, `ligas/${lid}/resumen/propiedad`);
  if (d) return { p: d.p || {}, _ut: d._ut };
  // primera vez: se construye a partir de la coleccion antigua (un documento por jugador)
  const lista = await db.lista(env, `ligas/${lid}/propiedad`);
  const p = {};
  for (const x of lista) { const { _id, _ut, ...resto } = x; p[_id] = resto; }
  return { p, _ut: null, _nuevo: true };
}
export function opMapa(lid, mapa, p) {
  const op = { poner: `ligas/${lid}/resumen/propiedad`, datos: { p } };
  if (mapa._nuevo) op.soloSiNoExiste = true; else op.version = mapa._ut;
  return op;
}
const CONFLICTO = "Ha cambiado algo a la vez. Recarga e inténtalo de nuevo";

const jornadaCerrada = (X, n) => !!((X.liga.cierres || {})[n] || ((X.clas.jornadas || []).find((j) => j.n === Number(n)) || {}).cerrada);

// ---------------- mantenimiento: muertes, anulaciones, cierre de subastas, nueva ronda ----------------
// Solo trabaja cuando hace falta: cuando termina alguna subasta o la ronda, o cuando hay datos nuevos de la importacion.
export async function mantenimiento(context, lid, { forzar = false } = {}) {
  const X = await contexto(context, lid);
  const { env } = X;
  const ahora = ahoraIso();
  const mant = X.liga.mant || {};
  const datos = String(X.clas.actualizado || "");
  if (X.liga.archivada) return { ok: true, saltado: true, archivada: true };   // temporada terminada: no se toca nada
  if (!forzar && mant.proximo && ahora < mant.proximo && mant.datos === datos) return { ok: true, saltado: true };

  const [mapa, subastas] = await Promise.all([leerMapa(env, lid), db.lista(env, ruta(X, "subastas"))]);
  let nManagers = X.liga.n_managers;
  if (nManagers === undefined || nManagers === null) nManagers = (await db.lista(env, ruta(X, "miembros"))).filter((m) => m.estado === "aprobado").length;
  const P = { ...mapa.p };
  let mapaCambia = !!mapa._nuevo;
  const ops = [], informe = [];
  const saldo = {};
  const suma = (uid, k) => { if (uid) saldo[uid] = r1((saldo[uid] || 0) + k); };
  const fuera = {};            // uid -> jugadores que salen de su plantilla
  const entran = {};           // uid -> jugadores que entran
  const salir = (uid, pid) => { (fuera[uid] = fuera[uid] || []).push(pid); };

  // repartos antiguos (antes llegaban protegidos): se les quita la proteccion
  for (const [pid, p] of Object.entries(P)) if (!p.origen && p.protegido_hasta) { P[pid] = { ...p, protegido_hasta: null, origen: "reparto" }; mapaCambia = true; }

  // 1) muertos, despedidos y retirados: salen sin devolver dinero; se anulan las operaciones posteriores a la muerte
  const bajas = Object.keys(P).filter((pid) => X.J[pid] && X.J[pid].estado !== "activo");
  if (bajas.length) {
    const movs = await db.lista(env, ruta(X, "movimientos"));
    for (const pid of bajas) {
      const j = X.J[pid], muerte = X.muertes[pid] || null;
      if (muerte) {
        for (const mv of movs.filter((x) => x.pid === pid && !x.anulado && x.fecha > muerte)) {
          if (mv.tipo === "subasta" || mv.tipo === "reparto") suma(mv.a, mv.precio || 0);
          else if (mv.tipo === "venta") suma(mv.de, -(mv.precio || 0));
          else if (["clausula", "traspaso", "intercambio", "compra"].includes(mv.tipo)) { suma(mv.a, mv.precio || 0); suma(mv.de, -(mv.recibido ?? mv.precio ?? 0)); }
          ops.push({ cambiar: ruta(X, `movimientos/${mv._id}`), datos: { anulado: true, anulado_por: "muerte" } });
          mv.anulado = true;
          informe.push(`anulada ${mv.tipo} de ${j.nombre}`);
          // traspaso o intercambio con varios jugadores: se deshace entero (los demas jugadores vuelven a su dueno anterior)
          if (mv.grupo) for (const otro of movs.filter((x) => x.grupo === mv.grupo && x._id !== mv._id && !x.anulado)) {
            if (!P[otro.pid] || P[otro.pid].uid !== otro.a || bajas.includes(otro.pid)) continue;   // ya se ha movido otra vez: se deja
            suma(otro.a, otro.precio || 0); suma(otro.de, -(otro.recibido ?? otro.precio ?? 0));
            P[otro.pid] = { uid: otro.de, desde: ahora, blindaje: 0, protegido_hasta: null, origen: "devuelto" };
            salir(otro.a, otro.pid); (entran[otro.de] = entran[otro.de] || []).push(otro.pid);
            ops.push({ cambiar: ruta(X, `movimientos/${otro._id}`), datos: { anulado: true, anulado_por: "muerte" } });
            otro.anulado = true;
            avisar(context, ops, otro.de, lid, `${nomJ(X, otro.pid)} vuelve a tu equipo: ${j.nombre} murió antes del ${mv.tipo} y la operación se ha deshecho`, "baja");
            informe.push(`deshecho ${mv.tipo}: ${nomJ(X, otro.pid)} vuelve`);
          }
        }
      }
      // despedidos o retirados: se devuelve un porcentaje de su precio (los muertos no devuelven nada)
      let devuelto = 0;
      if (j.estado !== "muerto") {
        const pct = Number((X.aj.plantilla || {}).despido_devolucion_porcentaje ?? 75);
        devuelto = r1(X.precio(pid) * pct / 100);
        suma(P[pid].uid, devuelto);
      }
      salir(P[pid].uid, pid);
      ops.push(mov(X, { pid, de: P[pid].uid, a: null, tipo: "baja_" + j.estado, precio: devuelto }));
      avisar(context, ops, P[pid].uid, lid, j.estado === "muerto" ? `${j.nombre} ha muerto y sale de tu plantilla` : `${j.nombre} ha sido despedido en FUMBBL: recuperas ${devuelto}k`, "baja");
      delete P[pid];
      mapaCambia = true;
    }
  }
  if (bajas.length) await anularOfertas(context, env, lid, ops, { pids: bajas, motivo: `${bajas.map((p) => nomJ(X, p)).join(", ")} ya no ${bajas.length > 1 ? "están" : "está"} disponible (muerte o despido en FUMBBL)` });
  // jugadores que ya no estan activos en una subasta abierta: se cancela
  const vivas = [];
  for (const s of subastas) {
    if (X.J[s._id] && X.J[s._id].estado !== "activo") ops.push({ borrar: ruta(X, `subastas/${s._id}`) });
    else vivas.push(s);
  }

  // 2) subastas terminadas
  const terminadas = vivas.filter((s) => s.fin <= ahora);
  const ganadores = [...new Set(terminadas.map((s) => s.pujador).filter(Boolean))];
  const conSaldo = [...new Set([...ganadores, ...Object.keys(saldo)])];
  const conPlantilla = [...new Set([...ganadores, ...Object.keys(fuera), ...Object.keys(entran)])];
  const [miembros, plantillas] = await Promise.all([
    Promise.all(conSaldo.map((uid) => db.leer(env, ruta(X, `miembros/${uid}`)))),
    Promise.all(conPlantilla.map((uid) => db.leer(env, ruta(X, `plantillas/${uid}`))))]);
  const M = Object.fromEntries(conSaldo.map((uid, i) => [uid, miembros[i]]).filter(([, m]) => m));
  const PL = Object.fromEntries(conPlantilla.map((uid, i) => [uid, plantillas[i] || { jugadores: [] }]));
  const comprometido = {};
  for (const s of vivas) if (s.pujador && s.fin > ahora) comprometido[s.pujador] = (comprometido[s.pujador] || 0) + s.puja;
  for (const s of terminadas) {
    ops.push({ borrar: ruta(X, `subastas/${s._id}`), version: s._ut });
    const g = s.pujador && M[s.pujador];
    const actuales = g ? ((PL[g.uid].jugadores || []).filter((x) => !(fuera[g.uid] || []).includes(x)).concat(entran[g.uid] || [])) : [];
    if (g && g.estado === "aprobado" && !P[s._id] && disponible(X, g) + (saldo[g.uid] || 0) - (comprometido[g.uid] || 0) >= s.puja && !comprobarLimites(X, g, actuales, [s._id])) {
      suma(g.uid, -s.puja);
      P[s._id] = { uid: g.uid, desde: ahora, blindaje: 0, protegido_hasta: sumarDias(ahora, Number((X.aj.clausulas || {}).proteccion_dias ?? 14)), origen: "subasta" };
      mapaCambia = true;
      (entran[g.uid] = entran[g.uid] || []).push(s._id);
      ops.push(mov(X, { pid: s._id, de: null, a: g.uid, tipo: "subasta", precio: s.puja }));
      avisar(context, ops, g.uid, lid, `Has ganado la subasta de ${nomJ(X, s._id)} por ${s.puja}k`, "subasta");
      informe.push(`${g.nick} gana la subasta de ${X.J[s._id] ? X.J[s._id].nombre : s._id} por ${s.puja}k`);
    }
  }
  for (const uid of conPlantilla) if ((fuera[uid] || []).length || (entran[uid] || []).length)
    ops.push({ poner: ruta(X, `plantillas/${uid}`), datos: sinJugadores(PL[uid], fuera[uid] || [], entran[uid] || []) });
  for (const [uid, k] of Object.entries(saldo)) if (k && M[uid]) ops.push({ cambiar: ruta(X, `miembros/${uid}`), datos: { saldo: r1((M[uid].saldo || 0) + k) }, version: M[uid]._ut });
  if (mapaCambia) ops.push(opMapa(lid, mapa, P));

  // 3) nueva ronda de subasta si ha terminado la anterior
  const mer = { ...(X.liga.mercado || {}) };
  const mc = X.aj.mercado || {};
  const abiertas = vivas.filter((s) => s.fin > ahora);
  const nuevas = [];
  if (!mer.fin_ronda || mer.fin_ronda <= ahora) {
    const ocupados = new Set([...Object.keys(P), ...abiertas.map((s) => s._id)]);
    const libres = Object.keys(X.J).filter((pid) => X.fichable(pid) && !ocupados.has(pid) && X.precio(pid) > 0);
    const n = Math.min(Number(mc.subasta_jugadores_por_ronda || 10), libres.length);
    // las rondas van seguidas: la nueva termina N dias despues del fin de la anterior (asi siguen sincronizadas con las jornadas
    // aunque nadie entre justo cuando acaba una ronda). La primera ronda cuenta desde ahora.
    const dias = Number(mc.subasta_dias_por_ronda || 14);
    let fin = mer.fin_ronda ? sumarDias(mer.fin_ronda, dias) : sumarDias(ahora, dias);
    while (fin <= ahora) fin = sumarDias(fin, dias);
    for (let i = 0; i < n; i++) {
      const k = i + (crypto.getRandomValues(new Uint32Array(1))[0] % (libres.length - i));
      [libres[i], libres[k]] = [libres[k], libres[i]];
      const pid = libres[i];
      nuevas.push(fin);
      ops.push({ poner: ruta(X, `subastas/${pid}`), datos: { pid, ronda: (mer.ronda || 0) + 1, salida: Math.ceil(X.precio(pid) * Number(mc.subasta_precio_salida_porcentaje || 85) / 100),
        puja: 0, pujador: null, pujador_nick: null, fin, inicio: ahora }, soloSiNoExiste: true });
    }
    Object.assign(mer, { ronda: (mer.ronda || 0) + 1, fin_ronda: fin, inicio_ronda: ahora });
    informe.push(`nueva ronda de subasta con ${n} jugadores`);
  }
  // proxima vez que hara falta trabajar: la subasta que antes termine o el fin de la ronda
  const proximo = [mer.fin_ronda, ...abiertas.map((s) => s.fin), ...nuevas].filter(Boolean).sort()[0] || sumarDias(ahora, 1);
  ops.push({ cambiar: `ligas/${lid}`, datos: { mercado: mer, mant: { proximo, datos }, n_managers: nManagers }, version: X.liga._ut });
  try { await db.lote(env, ops); } catch (e) { if (e.status !== 409) throw e; return { ok: false, conflicto: true }; }
  X.liga.mercado = mer;
  return { ok: true, informe };
}

// ---------------- convocados por jornada ----------------
export async function convocar(context, u, b) {
  const X = await contexto(context, b.liga);
  const m = await miembroActivo(X, u.uid);
  const pl = (await db.leer(X.env, ruta(X, `plantillas/${u.uid}`))) || { jugadores: [], convocados: [], convocatorias: {} };
  const n = parseInt(b.jornada, 10);
  if (!(n >= 1 && n <= 99)) throw new Fallo("Elige una jornada");
  if (jornadaCerrada(X, n)) throw new Fallo(`La jornada ${n} ya ha terminado: sus convocados están bloqueados`);
  const max = Number((X.aj.plantilla || {}).titulares || 11);
  const nuevos = [...new Set((b.convocados || []).map(String))];
  if (nuevos.length > max) throw new Fallo(`Como mucho ${max} convocados`);
  for (const pid of nuevos) if (!(pl.jugadores || []).includes(pid)) throw new Fallo("Solo puedes convocar jugadores de tu plantilla");
  // quien ya ha jugado su partido de esa jornada no puede cambiar de estado (ni entrar ni salir)
  const jugado = new Set(X.jugados[String(n)] || []);
  const conv = pl.convocatorias || {};
  // convocatoria vigente para esa jornada: la suya, o la de la jornada anterior mas cercana
  const previas = Object.keys(conv).map(Number).filter((x) => x <= n).sort((a2, b2) => b2 - a2);
  const antes = new Set(previas.length ? conv[previas[0]] : (pl.convocados || []));
  const cambian = (pl.jugadores || []).filter((pid) => jugado.has(pid) && antes.has(pid) !== nuevos.includes(pid));
  if (cambian.length) throw new Fallo(`${cambian.map((p) => X.J[p] ? X.J[p].nombre : p).join(", ")} ya ha jugado su partido de la jornada ${n}: no se puede cambiar`);
  await db.lote(X.env, [{ poner: ruta(X, `plantillas/${u.uid}`), datos: { jugadores: pl.jugadores || [], convocados: pl.convocados || [], convocatorias: { ...conv, [n]: nuevos } } },
    alineacion(X, u.uid, nuevos, n)]);
  return { ok: true, nick: m.nick, jornada: n };
}

// ---------------- subasta: pujar ----------------
export async function pujar(context, u, b) {
  const X = await contexto(context, b.liga);
  const m = await miembroActivo(X, u.uid);
  const pid = String(b.pid);
  const s = await db.leer(X.env, ruta(X, `subastas/${pid}`));
  if (!s || s.fin <= ahoraIso()) throw new Fallo("Esa subasta ya ha terminado");
  if (s.pujador === u.uid) throw new Fallo("Ya vas ganando esta subasta");
  const mc = X.aj.mercado || {};
  const cant = r1(Number(b.cantidad));
  const minimo = s.puja ? Math.max(r1(s.puja * (1 + Number(mc.subasta_subida_minima_porcentaje || 5) / 100)), s.puja + Number(mc.subasta_subida_minima_k || 1)) : s.salida;
  if (!(cant >= minimo)) throw new Fallo(`La puja mínima es ${Math.ceil(minimo * 10) / 10}k`);
  if (disponible(X, m) < 0) throw new Fallo("Con saldo negativo no puedes pujar");
  const plM = await db.leer(X.env, ruta(X, `plantillas/${u.uid}`));
  const lim = comprobarLimites(X, m, (plM && plM.jugadores) || [], [pid]);
  if (lim) throw new Fallo(lim);
  const todas = await db.consulta(X.env, `ligas/${X.lid}`, "subastas", { filtros: [["pujador", "==", u.uid]] });
  const ocupado = todas.filter((x) => x._id !== pid && x.fin > ahoraIso()).reduce((a, x) => a + x.puja, 0);
  if (cant > disponible(X, m) - ocupado) throw new Fallo(`No te llega: tienes ${disponible(X, m)}k y ${r1(ocupado)}k ya comprometidos en otras pujas`);
  let fin = s.fin;
  const h = Number(mc.subasta_prorroga_horas || 24);
  if (mc.subasta_prorroga_activada !== false && new Date(s.fin).getTime() - Date.now() < h * 3600e3) fin = new Date(Date.now() + h * 3600e3).toISOString();
  try {
    const opsP = [{ cambiar: ruta(X, `subastas/${pid}`), datos: { puja: cant, pujador: u.uid, pujador_nick: m.nick, fin, pujas: (s.pujas || 0) + 1 }, version: s._ut }];
    if (s.pujador && s.pujador !== u.uid) avisar(context, opsP, s.pujador, X.lid, `${m.nick} te ha superado la puja por ${nomJ(X, pid)}: ${cant}k`, "puja");
    await anularSinFondos(context, X, opsP, u.uid, m.nick, r1(disponible(X, m) - ocupado - cant));
    if (b.simular) return (context._push = [], simulado(opsP, u.uid));
    await db.lote(X.env, opsP);
  } catch (e) { if (e.status === 409) throw new Fallo("Alguien ha pujado a la vez. Recarga e inténtalo de nuevo"); throw e; }
  return { ok: true, fin, prorroga: fin !== s.fin };
}

// dinero comprometido en pujas que el manager va ganando, y dinero libre (saldo - pujado)
async function pujado(X, uid) {
  const s = await db.consulta(X.env, `ligas/${X.lid}`, "subastas", { filtros: [["pujador", "==", uid]] });
  const ahora = ahoraIso();
  return r1(s.filter((x) => x.fin > ahora).reduce((a, x) => a + (x.puja || 0), 0));
}
async function libre(X, m) { return r1(disponible(X, m) - (await pujado(X, m.uid || m._id))); }

// Anula las ofertas pendientes que este manager ya no puede pagar con el dinero que le queda libre
async function anularSinFondos(context, X, ops, uid, nick, queda, excepto = null) {
  const ya = new Set(ops.map((o) => o.cambiar).filter(Boolean));
  const pend = await db.consulta(X.env, `ligas/${X.lid}`, "ofertas", { filtros: [["estado", "==", "pendiente"]] });
  for (const o of pend) {
    if (o._id === excepto || ya.has(ruta(X, `ofertas/${o._id}`))) continue;
    const paga = o.de === uid && o.dinero > 0 ? o.dinero : o.para === uid && o.dinero < 0 ? -o.dinero : 0;
    if (!paga || paga <= queda) continue;
    const motivo = `${nick} ya no tiene dinero suficiente (le quedan ${r1(Math.max(queda, 0))}k libres y la oferta es de ${paga}k)`;
    ops.push({ cambiar: ruta(X, `ofertas/${o._id}`), datos: { estado: "anulada", motivo, respondida: ahoraIso() }, oferta: o, motivo });
    avisar(context, ops, o.de, X.lid, `Tu oferta a ${o.para_nick} se ha anulado: ${motivo}`, "oferta");
    avisar(context, ops, o.para, X.lid, `La oferta de ${o.de_nick} se ha anulado: ${motivo}`, "oferta");
  }
}

// Modo "simular": no se guarda nada; se devuelve que ofertas tuyas se anularian si haces la accion
function simulado(ops, uid) {
  return { simulado: true, anularia: ops.filter((o) => o.oferta && (o.oferta.de === uid || o.oferta.para === uid))
    .map((o) => ({ de: o.oferta.de, de_nick: o.oferta.de_nick, para: o.oferta.para, para_nick: o.oferta.para_nick, doy: o.oferta.doy || [], pido: o.oferta.pido || [], dinero: o.oferta.dinero || 0, motivo: o.motivo })) };
}

async function opsAnular(context, X, opciones) { const ops = []; await anularOfertas(context, X.env, X.lid, ops, opciones); return ops; }

// ---------------- venta rapida ----------------
export async function venderRapido(context, u, b) {
  const X = await contexto(context, b.liga);
  const m = await miembroActivo(X, u.uid);
  const pid = String(b.pid);
  const mapa = await leerMapa(X.env, X.lid);
  const p = mapa.p[pid];
  if (!p || p.uid !== u.uid) throw new Fallo("Ese jugador no es tuyo");
  if ((protegido(p) && p.origen !== "subasta") || sinRevancha(p)) throw new Fallo("Ese jugador llegó por cláusula, traspaso o intercambio y todavía no se puede vender rápido");
  const mc = X.aj.mercado || {};
  if (mc.venta_rapida_toda_la_temporada === false && !enPrimerasSemanas(X)) throw new Fallo("La venta rápida solo está permitida al inicio de la temporada");
  const cobro = r1(X.precio(pid) * Number(mc.venta_rapida_porcentaje || 80) / 100);
  const pl = await db.leer(X.env, ruta(X, `plantillas/${u.uid}`));
  const P = { ...mapa.p }; delete P[pid];
  const opsV = [
    opMapa(X.lid, mapa, P),
    { poner: ruta(X, `plantillas/${u.uid}`), datos: sinJugadores(pl, [pid]) },
    { cambiar: ruta(X, `miembros/${u.uid}`), datos: { saldo: r1((m.saldo || 0) + cobro) }, version: m._ut },
    mov(X, { pid, de: u.uid, a: null, tipo: "venta", precio: cobro }),
    ...(await opsAnular(context, X, { pids: [pid], motivo: `${nomJ(X, pid)} se ha vendido` })),
  ];
  if (b.simular) return (context._push = [], simulado(opsV, u.uid));
  try { await db.lote(X.env, opsV); } catch (e) { if (e.status === 409) throw new Fallo(CONFLICTO); throw e; }
  return { ok: true, cobro };
}

// ---------------- venta publica: el dueno pone precio y cualquiera puede comprarlo directamente ----------------
export async function ponerEnVenta(context, u, b) {
  const X = await contexto(context, b.liga);
  await miembroActivo(X, u.uid);
  const pid = String(b.pid);
  const mapa = await leerMapa(X.env, X.lid);
  const p = mapa.p[pid];
  if (!p || p.uid !== u.uid) throw new Fallo("Ese jugador no es tuyo");
  const P = { ...mapa.p, [pid]: { ...p } };
  if (b.quitar) {
    if (!p.venta) throw new Fallo("Ese jugador no está en venta");
    delete P[pid].venta;
  } else {
    if (protegido(p) || sinRevancha(p)) throw new Fallo(`${nomJ(X, pid)} está protegido frente a traspasos: todavía no se puede poner en venta`);
    if (!X.fichable(pid)) throw new Fallo("Ese jugador ya no está disponible");
    const minimo = r1(X.precio(pid) * Number((X.aj.mercado || {}).venta_rapida_porcentaje || 80) / 100);
    const precio = r1(Number(b.precio));
    if (!(precio >= minimo)) throw new Fallo(`El precio mínimo es ${minimo}k (lo que te darían por la venta rápida)`);
    P[pid].venta = { precio, fecha: ahoraIso() };
  }
  try { await db.lote(X.env, [opMapa(X.lid, mapa, P)]); } catch (e) { if (e.status === 409) throw new Fallo(CONFLICTO); throw e; }
  return { ok: true };
}

export async function comprarVenta(context, u, b) {
  const X = await contexto(context, b.liga);
  const comprador = await miembroActivo(X, u.uid);
  const pid = String(b.pid);
  const mapa = await leerMapa(X.env, X.lid);
  const p = mapa.p[pid];
  if (!p || !p.venta) throw new Fallo("Ese jugador ya no está en venta");
  if (p.uid === u.uid) throw new Fallo("Ya es tuyo");
  if (!X.fichable(pid)) throw new Fallo(`${nomJ(X, pid)} ya no está disponible (muerte o despido en FUMBBL): la compra se cancela`);
  const precio = r1(p.venta.precio);
  if (b.precio !== undefined && r1(Number(b.precio)) !== precio) throw new Fallo(`El precio ha cambiado: ahora es ${precio}k. Recarga y vuelve a mirarlo`);
  if (disponible(X, comprador) < 0) throw new Fallo("Con saldo negativo no puedes fichar");
  const tengo = await libre(X, comprador);
  if (tengo < precio) throw new Fallo(`Cuesta ${precio}k y solo tienes ${tengo}k libres (descontando lo pujado)`);
  const [vendedor, plA, plB] = await Promise.all([miembroActivo(X, p.uid), db.leer(X.env, ruta(X, `plantillas/${p.uid}`)), db.leer(X.env, ruta(X, `plantillas/${u.uid}`))]);
  const lim = comprobarLimites(X, comprador, (plB && plB.jugadores) || [], [pid]);
  if (lim) throw new Fallo(lim);
  const ahora = ahoraIso();
  const ops = [
    opMapa(X.lid, mapa, { ...mapa.p, [pid]: { uid: u.uid, desde: ahora, blindaje: 0, origen: "compra", protegido_hasta: sumarDias(ahora, Number((X.aj.clausulas || {}).proteccion_dias ?? 14)) } }),
    { poner: ruta(X, `plantillas/${p.uid}`), datos: sinJugadores(plA, [pid]) },
    { poner: ruta(X, `plantillas/${u.uid}`), datos: sinJugadores(plB, [], [pid]) },
    { cambiar: ruta(X, `miembros/${u.uid}`), datos: { saldo: r1((comprador.saldo || 0) - precio) }, version: comprador._ut },
    { cambiar: ruta(X, `miembros/${p.uid}`), datos: { saldo: r1((vendedor.saldo || 0) + precio) }, version: vendedor._ut },
    mov(X, { pid, de: p.uid, a: u.uid, tipo: "compra", precio, recibido: precio }),
  ];
  await anularOfertas(context, X.env, X.lid, ops, { pids: [pid], motivo: `${comprador.nick} ha comprado a ${nomJ(X, pid)} en el mercado` });
  await anularSinFondos(context, X, ops, u.uid, comprador.nick, r1(tengo - precio));
  if (b.simular) return (context._push = [], simulado(ops, u.uid));
  avisar(context, ops, p.uid, X.lid, `${comprador.nick} te ha comprado a ${nomJ(X, pid)} por ${precio}k`, "venta");
  try { await db.lote(X.env, ops); } catch (e) { if (e.status === 409) throw new Fallo(CONFLICTO); throw e; }
  return { ok: true, precio, a: vendedor.nick };
}

// ---------------- blindaje ----------------
export async function blindar(context, u, b) {
  const X = await contexto(context, b.liga);
  const m = await miembroActivo(X, u.uid);
  const pid = String(b.pid);
  const k = r1(Number(b.k));
  if (!(k > 0)) throw new Fallo("Escribe cuánto quieres invertir");
  const mapa = await leerMapa(X.env, X.lid);
  const p = mapa.p[pid];
  if (!p || p.uid !== u.uid) throw new Fallo("Ese jugador no es tuyo");
  const tengo = await libre(X, m);
  if (tengo < k) throw new Fallo(`No tienes tanto dinero libre: ${tengo}k (descontando lo pujado)`);
  const coste = Number((X.aj.clausulas || {}).blindaje_coste_por_k_subido || 0.5);
  const sube = r1(k / coste);
  try {
    const opsB = [
      opMapa(X.lid, mapa, { ...mapa.p, [pid]: { ...p, blindaje: r1((p.blindaje || 0) + sube) } }),
      { cambiar: ruta(X, `miembros/${u.uid}`), datos: { saldo: r1((m.saldo || 0) - k) }, version: m._ut },
    ];
    await anularSinFondos(context, X, opsB, u.uid, m.nick, r1(tengo - k));
    if (b.simular) return (context._push = [], simulado(opsB, u.uid));
    await db.lote(X.env, opsB);
  } catch (e) { if (e.status === 409) throw new Fallo("Ha cambiado algo a la vez. Recarga e inténtalo de nuevo"); throw e; }
  return { ok: true, clausula: precioClausula(X, pid, { blindaje: (p.blindaje || 0) + sube }) };
}

// ---------------- clausula ----------------
export async function pagarClausula(context, u, b) {
  const X = await contexto(context, b.liga);
  const c = X.aj.clausulas || {};
  if (c.activadas === false) throw new Fallo("Las cláusulas están desactivadas en esta liga");
  if (enPrimerasSemanas(X)) throw new Fallo("En las primeras semanas de la temporada no se pueden pagar cláusulas");
  const comprador = await miembroActivo(X, u.uid);
  const pid = String(b.pid);
  const mapa = await leerMapa(X.env, X.lid);
  const p = mapa.p[pid];
  if (!p) throw new Fallo("Ese jugador no tiene dueño");
  if (p.uid === u.uid) throw new Fallo("Ya es tuyo");
  if (protegido(p)) throw new Fallo("Ese jugador está protegido frente a cláusulas");
  if (sinRevancha(p) && p.revancha_uid === u.uid) throw new Fallo("Te lo robaron hace poco: todavía no puedes recuperarlo con su cláusula");
  if (!X.fichable(pid)) throw new Fallo("Ese jugador ya no está disponible");
  const precio = precioClausula(X, pid, p);
  const plC = await db.leer(X.env, ruta(X, `plantillas/${u.uid}`));
  const limC = comprobarLimites(X, comprador, (plC && plC.jugadores) || [], [pid]);
  if (limC) throw new Fallo(limC);
  const tengoC = await libre(X, comprador);
  if (tengoC < precio) throw new Fallo(`La cláusula es de ${precio}k y solo tienes ${tengoC}k libres (descontando lo pujado)`);
  const vendedor = await db.leer(X.env, ruta(X, `miembros/${p.uid}`));
  const recibido = r1(precio * (1 - Number(c.porcentaje_que_se_pierde || 0) / 100));
  const [plA, plB] = await Promise.all([db.leer(X.env, ruta(X, `plantillas/${p.uid}`)), db.leer(X.env, ruta(X, `plantillas/${u.uid}`))]);
  const ahora = ahoraIso();
  try {
    const opsC = [
      opMapa(X.lid, mapa, { ...mapa.p, [pid]: { uid: u.uid, desde: ahora, blindaje: 0, origen: "clausula", protegido_hasta: sumarDias(ahora, Number(c.proteccion_dias ?? 14)),
        revancha_uid: p.uid, revancha_hasta: sumarDias(ahora, Number(c.sin_revancha_dias ?? 28)) } }),
      { poner: ruta(X, `plantillas/${p.uid}`), datos: sinJugadores(plA, [pid]) },
      { poner: ruta(X, `plantillas/${u.uid}`), datos: sinJugadores(plB, [], [pid]) },
      { cambiar: ruta(X, `miembros/${u.uid}`), datos: { saldo: r1((comprador.saldo || 0) - precio) }, version: comprador._ut },
      { cambiar: ruta(X, `miembros/${p.uid}`), datos: { saldo: r1((vendedor.saldo || 0) + recibido) }, version: vendedor._ut },
      mov(X, { pid, de: p.uid, a: u.uid, tipo: "clausula", precio, recibido }),
      ...(await opsAnular(context, X, { pids: [pid], motivo: `${comprador.nick} ha pagado la cláusula de ${nomJ(X, pid)}` })),
    ];
    avisar(context, opsC, p.uid, X.lid, `${comprador.nick} ha pagado la cláusula de ${nomJ(X, pid)} (${precio}k) y ahora es suyo. Recibes ${recibido}k`, "clausula");
    await anularSinFondos(context, X, opsC, u.uid, comprador.nick, r1(tengoC - precio));
    if (b.simular) return (context._push = [], simulado(opsC, u.uid));
    await db.lote(X.env, opsC);
  } catch (e) { if (e.status === 409) throw new Fallo("Ha cambiado algo a la vez. Recarga e inténtalo de nuevo"); throw e; }
  return { ok: true, precio, a: vendedor.nick };
}


// ---------------- ofertas pendientes que dejan de tener sentido ----------------
// Se anulan las ofertas pendientes en las que aparece alguno de estos jugadores (o este manager), y se avisa a las dos partes.
export async function anularOfertas(context, env, lid, ops, { pids = [], uid = null, motivo = "", excepto = null }) {
  const S = new Set(pids.map(String));
  if (!S.size && !uid) return 0;
  const pend = await db.consulta(env, `ligas/${lid}`, "ofertas", { filtros: [["estado", "==", "pendiente"]] });
  let n = 0;
  for (const o of pend) {
    if (o._id === excepto) continue;
    if (!(uid && (o.de === uid || o.para === uid)) && ![...(o.doy || []), ...(o.pido || [])].some((p) => S.has(String(p)))) continue;
    ops.push({ cambiar: `ligas/${lid}/ofertas/${o._id}`, datos: { estado: "anulada", motivo, respondida: ahoraIso() }, oferta: o, motivo });
    avisar(context, ops, o.de, lid, `Tu oferta a ${o.para_nick} se ha anulado: ${motivo}`, "oferta");
    avisar(context, ops, o.para, lid, `La oferta de ${o.de_nick} se ha anulado: ${motivo}`, "oferta");
    n++;
  }
  return n;
}

// ---------------- ofertas: traspaso (dinero por jugadores) e intercambio (jugadores y dinero) ----------------
const limpiarMensaje = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 300);
const conMensaje = (texto, msj) => (msj ? `${texto} · «${msj}»` : texto);

export async function ofertar(context, u, b) {
  const X = await contexto(context, b.liga);
  const yo = await miembroActivo(X, u.uid);
  const otro = await miembroActivo(X, String(b.para)).catch(() => { throw new Fallo("Ese manager no está en la liga"); });
  const ops = await crearOferta(context, X, yo, otro, b, { aviso: "te ofrece" });
  await db.lote(X.env, ops);
  return { ok: true, id: ops[0].poner.split("/").pop() };
}

// Prepara (sin guardar) una oferta nueva de "yo" a "otro". Comprueba todo lo necesario.
async function crearOferta(context, X, yo, otro, b, { aviso, contraofertaDe = null }) {
  if (otro.uid === yo.uid) throw new Fallo("No puedes hacerte una oferta a ti mismo");
  const doy = [...new Set((b.doy || []).map(String))], pido = [...new Set((b.pido || []).map(String))];
  const dinero = r1(Number(b.dinero) || 0);   // > 0: pago yo; < 0: paga el otro
  const mensaje = limpiarMensaje(b.mensaje);
  if (!doy.length && !pido.length) throw new Fallo("La oferta tiene que incluir algún jugador");
  // las dos partes tienen que dar algo (jugadores o dinero)
  if (!doy.length && !(dinero > 0)) throw new Fallo("Tienes que ofrecer algo a cambio: algún jugador o dinero");
  if (!pido.length && !(dinero < 0)) throw new Fallo(`Tienes que pedir algo a ${otro.nick}: algún jugador o dinero`);
  if (doy.length && pido.length && (X.aj.mercado || {}).intercambios_activados === false) throw new Fallo("Los intercambios están desactivados en esta liga");
  // no se puede repetir una oferta con los mismos jugadores (solo cambiando el dinero): hay que cancelar la anterior
  const clave = (a, b2) => [...a].map(String).sort().join(",") + "|" + [...b2].map(String).sort().join(",");
  const mias = await db.consulta(X.env, `ligas/${X.lid}`, "ofertas", { filtros: [["de", "==", yo.uid]] });
  if (mias.some((x) => x.estado === "pendiente" && x.para === otro.uid && clave(x.doy || [], x.pido || []) === clave(doy, pido)))
    throw new Fallo("Ya tienes una oferta pendiente con esos mismos jugadores. Si quieres cambiar el dinero, cancela antes la anterior");
  await validarOferta(X, { de: yo.uid, para: otro.uid, doy, pido, dinero }, yo, otro);
  const id = db.nuevoId();
  const ops = [{ poner: ruta(X, `ofertas/${id}`), datos: { de: yo.uid, de_nick: yo.nick, para: otro.uid, para_nick: otro.nick, doy, pido, dinero,
    mensaje: mensaje || null, contraoferta_de: contraofertaDe, estado: "pendiente", fecha: ahoraIso() } }];
  const da = [...doy.map((p) => nomJ(X, p)), ...(dinero > 0 ? [dinero + "k"] : [])].join(" + ");
  const pide = [...pido.map((p) => nomJ(X, p)), ...(dinero < 0 ? [-dinero + "k"] : [])].join(" + ");
  avisar(context, ops, otro.uid, X.lid, conMensaje(`${yo.nick} ${aviso} ${da} por ${pide}`, mensaje), "oferta");
  return ops;
}

async function validarOferta(X, o, de, para) {
  const mapa = await leerMapa(X.env, X.lid);
  const P = mapa.p;
  for (const pid of [...o.doy, ...o.pido]) if (X.J[pid] && X.J[pid].estado !== "activo")
    throw new Fallo(`${nombre(X, pid)} ${X.J[pid].estado === "muerto" ? "ha muerto" : "ya no juega en FUMBBL"}: la operación se cancela`);
  for (const pid of o.doy) { if (!P[pid] || P[pid].uid !== o.de) throw new Fallo(`${nombre(X, pid)} ya no es de ${de.nick}`); }
  for (const pid of o.pido) { if (!P[pid] || P[pid].uid !== o.para) throw new Fallo(`${nombre(X, pid)} ya no es de ${para.nick}`); }
  for (const pid of [...o.doy, ...o.pido]) if (protegido(P[pid]) || sinRevancha(P[pid])) throw new Fallo(`${nombre(X, pid)} está protegido frente a traspasos`);
  const [plDe, plPara] = await Promise.all([db.leer(X.env, ruta(X, `plantillas/${o.de}`)), db.leer(X.env, ruta(X, `plantillas/${o.para}`))]);
  const l1 = comprobarLimites(X, de, ((plDe && plDe.jugadores) || []).filter((x) => !o.doy.includes(x)), o.pido);
  const l2 = comprobarLimites(X, para, ((plPara && plPara.jugadores) || []).filter((x) => !o.pido.includes(x)), o.doy);
  if (l1) throw new Fallo(`${de.nick}: ${l1}`);
  if (l2) throw new Fallo(`${para.nick}: ${l2}`);
  if (o.dinero > 0 && (await libre(X, de)) < o.dinero) throw new Fallo(`${de.nick} no tiene ${o.dinero}k libres (descontando lo pujado)`);
  if (o.dinero < 0 && (await libre(X, para)) < -o.dinero) throw new Fallo(`${para.nick} no tiene ${-o.dinero}k libres (descontando lo pujado)`);
  return mapa;
}
const nombre = (X, pid) => (X.J[pid] ? X.J[pid].nombre : pid);

export async function responderOferta(context, u, b) {
  const X = await contexto(context, b.liga);
  const o = await db.leer(X.env, ruta(X, `ofertas/${b.id}`));
  if (!o || o.estado !== "pendiente") throw new Fallo("Esa oferta ya no está pendiente");
  const r = String(b.respuesta);
  const msj = limpiarMensaje(b.mensaje);
  if (r === "cancelar") { if (o.de !== u.uid) throw new Fallo("No es tu oferta", 403); }
  else if (o.para !== u.uid) throw new Fallo("Esa oferta no es para ti", 403);
  if (r === "rechazar" || r === "cancelar") {
    const opsR = [{ cambiar: ruta(X, `ofertas/${o._id}`), datos: { estado: r === "rechazar" ? "rechazada" : "cancelada", respondida: ahoraIso(), respuesta_mensaje: msj || null }, version: o._ut }];
    if (r === "rechazar") avisar(context, opsR, o.de, X.lid, conMensaje(`${o.para_nick} ha rechazado tu oferta`, msj), "oferta");
    await db.lote(X.env, opsR);
    return { ok: true };
  }
  // contraoferta: la oferta original queda como "contraofertada" y se crea una nueva en sentido contrario
  if (r === "contraofertar") {
    const [yo, otro] = await Promise.all([miembroActivo(X, o.para), miembroActivo(X, o.de)]);
    const ops = await crearOferta(context, X, yo, otro, b, { aviso: "te hace una contraoferta:", contraofertaDe: o._id });
    ops.push({ cambiar: ruta(X, `ofertas/${o._id}`), datos: { estado: "contraofertada", respondida: ahoraIso() }, version: o._ut });
    try { await db.lote(X.env, ops); } catch (e) { if (e.status === 409) throw new Fallo(CONFLICTO); throw e; }
    return { ok: true };
  }
  if (r !== "aceptar") throw new Fallo("Respuesta no válida");
  const [de, para] = await Promise.all([miembroActivo(X, o.de), miembroActivo(X, o.para)]);
  const mapa = await validarOferta(X, o, de, para);
  const P2 = { ...mapa.p };
  const [plDe, plPara] = await Promise.all([db.leer(X.env, ruta(X, `plantillas/${o.de}`)), db.leer(X.env, ruta(X, `plantillas/${o.para}`))]);
  const ahora = ahoraIso();
  const tipo = o.doy.length && o.pido.length ? "intercambio" : "traspaso";
  const proteccion = Number((X.aj.clausulas || {}).proteccion_dias ?? 14);
  const nDe = sinJugadores(plDe, o.doy, o.pido), nPara = sinJugadores(plPara, o.pido, o.doy);
  const ops = [
    { cambiar: ruta(X, `ofertas/${o._id}`), datos: { estado: "aceptada", respondida: ahora, respuesta_mensaje: msj || null }, version: o._ut },
    { poner: ruta(X, `plantillas/${o.de}`), datos: nDe }, { poner: ruta(X, `plantillas/${o.para}`), datos: nPara },
  ];
  const grupo = db.nuevoId();
  // el precio de cada jugador en el movimiento: el dinero repartido entre los jugadores que se reciben a cambio
  const pagaPorCadaPido = o.pido.length ? Math.max(o.dinero, 0) / o.pido.length : 0;
  const pagaPorCadaDoy = o.doy.length ? Math.max(-o.dinero, 0) / o.doy.length : 0;
  for (const pid of o.doy) {
    P2[pid] = { uid: o.para, desde: ahora, blindaje: 0, origen: tipo, protegido_hasta: sumarDias(ahora, proteccion) };
    ops.push(mov(X, { pid, de: o.de, a: o.para, tipo, precio: r1(pagaPorCadaDoy), recibido: r1(pagaPorCadaDoy), grupo }));
  }
  for (const pid of o.pido) {
    P2[pid] = { uid: o.de, desde: ahora, blindaje: 0, origen: tipo, protegido_hasta: sumarDias(ahora, proteccion) };
    ops.push(mov(X, { pid, de: o.para, a: o.de, tipo, precio: r1(pagaPorCadaPido), recibido: r1(pagaPorCadaPido), grupo }));
  }
  ops.push(opMapa(X.lid, mapa, P2));
  if (o.dinero) {
    ops.push({ cambiar: ruta(X, `miembros/${o.de}`), datos: { saldo: r1((de.saldo || 0) - o.dinero) }, version: de._ut });
    ops.push({ cambiar: ruta(X, `miembros/${o.para}`), datos: { saldo: r1((para.saldo || 0) + o.dinero) }, version: para._ut });
  }
  avisar(context, ops, o.de, X.lid, conMensaje(`${o.para_nick} ha aceptado tu oferta`, msj), "oferta");
  await anularOfertas(context, X.env, X.lid, ops, { pids: [...o.doy, ...o.pido], excepto: o._id,
    motivo: `${[...o.doy, ...o.pido].map((p) => nomJ(X, p)).join(", ")} ya ha cambiado de equipo` });
  if (o.dinero) {
    const pagador = o.dinero > 0 ? de : para;
    await anularSinFondos(context, X, ops, pagador.uid || pagador._id, pagador.nick, r1((await libre(X, pagador)) - Math.abs(o.dinero)), o._id);
  }
  if (b.simular) return (context._push = [], simulado(ops, u.uid));
  try { await db.lote(X.env, ops); } catch (e) { if (e.status === 409) throw new Fallo("Ha cambiado algo a la vez. Recarga e inténtalo de nuevo"); throw e; }
  return { ok: true };
}

// ---------------- vista del mercado para la web ----------------
export async function verMercado(context, u, lid) {
  await mantenimiento(context, lid).catch(() => null);
  const X = await contexto(context, lid);
  const { env } = X;
  const [subastas, movs, mapa] = await Promise.all([
    db.lista(env, ruta(X, "subastas")),
    db.consulta(env, `ligas/${lid}`, "movimientos", { orden: ["fecha", "DESCENDING"], limite: 25 }),
    leerMapa(env, lid)]);
  const out = { mercado: X.liga.mercado || {}, subastas: subastas.sort((a, b) => (a.fin < b.fin ? -1 : 1)), movimientos: movs,
    propiedad: Object.fromEntries(Object.entries(mapa.p).map(([pid, p]) => [pid, { uid: p.uid, clausula: precioClausula(X, pid, p), protegido_hasta: p.protegido_hasta || null,
      revancha_uid: p.revancha_uid || null, revancha_hasta: p.revancha_hasta || null, blindaje: p.blindaje || 0, origen: p.origen || null, venta: p.venta || null }])),
    primeras_semanas: enPrimerasSemanas(X), jornada_actual: jornadaActual(X) };
  if (u) {
    const m = await db.leer(env, ruta(X, `miembros/${u.uid}`));
    if (m && m.estado === "aprobado") {
      const [pl, de, para, muertos] = await Promise.all([db.leer(env, ruta(X, `plantillas/${u.uid}`)),
        db.consulta(env, `ligas/${lid}`, "ofertas", { filtros: [["de", "==", u.uid]] }),
        db.consulta(env, `ligas/${lid}`, "ofertas", { filtros: [["para", "==", u.uid]] }),
        db.consulta(env, `ligas/${lid}`, "movimientos", { filtros: [["de", "==", u.uid], ["tipo", "==", "baja_muerto"]] })]);
      out.yo = { uid: u.uid, nick: m.nick, saldo: m.saldo, disponible: disponible(X, m), plantilla: pl || { jugadores: [], convocados: [], convocatorias: {} },
        cementerio: muertos.map((x) => ({ pid: x.pid, fecha: x.fecha })),
        comprometido: r1(subastas.filter((s) => s.pujador === u.uid && s.fin > ahoraIso()).reduce((a, s) => a + s.puja, 0)),
        ofertas: [...de, ...para].sort((a, b) => ((a.respondida || a.fecha) < (b.respondida || b.fecha) ? 1 : -1)).slice(0, 60) };
    }
  }
  return out;
}

// ---------------- chat ----------------
// al 70% de las lecturas gratis del dia, el chat se congela hasta el dia siguiente
async function chatCongelado(env) {
  const u = await usoHoy(env).catch(() => null);
  return !!(u && (u.lecturas || 0) >= LIMITES.lecturas * 0.7);
}
const CONGELADO = "El chat está congelado hasta mañana para no pasar del límite gratuito de la web. El resto funciona con normalidad.";

export async function verChat(context, lid, desde) {
  const { env } = context;
  if (await chatCongelado(env)) return { mensajes: [], congelado: CONGELADO };
  const filtros = desde ? [["fecha", ">", String(desde)]] : [];
  const msgs = await db.consulta(env, `ligas/${lid}`, "chat", { filtros, orden: ["fecha", "DESCENDING"], limite: 80 });
  return { mensajes: msgs.reverse() };
}
export async function escribirChat(context, u, b) {
  const X = await contexto(context, b.liga);
  if ((X.aj.chat || {}).activado === false) throw new Fallo("El chat está desactivado en esta liga");
  if (await chatCongelado(X.env)) throw new Fallo(CONGELADO, 429);
  const m = await miembroActivo(X, u.uid);
  const texto = String(b.texto || "").trim().slice(0, 500);
  if (!texto) throw new Fallo("Mensaje vacío");
  await db.lote(X.env, [{ poner: ruta(X, `chat/${db.nuevoId()}`), datos: { uid: u.uid, nick: m.nick, texto, fecha: ahoraIso() } }]);
  return { ok: true };
}
