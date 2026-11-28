// API del fantasy: /api/<accion>. Todas las escrituras pasan por aqui (la base de datos no deja escribir desde el navegador).
import { json, Fallo, usuario, db, estatico, ahoraIso, guardarUso, usoHoy, LIMITES } from "../_lib.js";
import reglasBase from "../../reglas_fantasy.json";
import { avisar, enviarPendientes, verAvisos, avisosLeidos, guardarToken, borrarAvisos } from "../_avisos.js";
import { ponerEnVenta, comprarVenta, anularOfertas, leerMapa, opMapa, datosServidor, mantenimiento, convocar, pujar, venderRapido, blindar, pagarClausula, ofertar, responderOferta, verMercado, verChat, escribirChat } from "../_mercado.js";

const FICHABLES = new Set(["Regular", "Big Guy"]);
const NICK_OK = /^[A-Za-z0-9_.\-]{2,30}$/;

export async function onRequest(context) {
  const resp = await atender(context);
  const fin = Promise.all([enviarPendientes(context), guardarUso(context.env)]);
  if (context.waitUntil) context.waitUntil(fin); else await fin;
  return resp;
}

async function atender(context) {
  const { request, env, params } = context;
  const accion = (params.ruta || []).join("/");
  try {
    const url = new URL(request.url);
    if (request.method === "GET") {
      if (accion === "liga") return json(await verLiga(env, url.searchParams.get("l") || "fumbowl"));
      if (accion === "reglas_base") return json(reglasBase);
      if (accion === "ligas") return json(await listaLigas(env));
      if (accion === "avisos") return json(await verAvisos(env, (await usuario(request)).uid));
      if (accion === "uso") return json(await verUso(env, await usuario(request)));
      if (accion === "yo") return json(await yo(env, await usuario(request)));
      if (accion === "historial") return json({ historial: await db.consulta(env, `ligas/${url.searchParams.get("l") || "fumbowl"}`, "historial", { orden: ["fecha", "DESCENDING"], limite: 100 }) });
      if (accion === "exportar") return json(await exportar(env, url.searchParams.get("l") || "fumbowl"));
      if (accion === "mercado") {
        let u = null;
        try { u = await usuario(request); } catch (e) { u = null; }
        return json(await verMercado(context, u, url.searchParams.get("l") || "fumbowl"));
      }
      if (accion === "chat") { await usuario(request); return json(await verChat(context, url.searchParams.get("l") || "fumbowl", url.searchParams.get("desde"))); }
      if (accion === "mantenimiento") return json(await mantenimiento(context, url.searchParams.get("l") || "fumbowl", { forzar: url.searchParams.get("forzar") === "1" }));
      throw new Fallo("No existe", 404);
    }
    if (request.method !== "POST") throw new Fallo("Método no permitido", 405);
    const u = await usuario(request);
    const b = await request.json().catch(() => ({}));
    if (accion === "registro") return json(await registro(env, u, b));
    if (accion === "avisos_leidos") return json(await avisosLeidos(env, u.uid));
    if (accion === "avisos_borrar") return json(await borrarAvisos(env, u.uid, b));
    if (accion === "push") return json(await guardarToken(env, u.uid, b.token, !!b.quitar));
    if (accion === "solicitar") return json(await solicitar(context, u, b));
    if (accion === "admin") return json(await admin(context, u, b));
    if (accion === "superadmin") return json(await superadmin(context, u, b));
    b.liga = String(b.liga || "fumbowl");
    if (accion === "convocar") return json(await convocar(context, u, b));
    if (accion === "pujar") return json(await pujar(context, u, b));
    if (accion === "vender") return json(await venderRapido(context, u, b));
    if (accion === "poner_venta") return json(await ponerEnVenta(context, u, b));
    if (accion === "comprar") return json(await comprarVenta(context, u, b));
    if (accion === "blindar") return json(await blindar(context, u, b));
    if (accion === "clausula") return json(await pagarClausula(context, u, b));
    if (accion === "ofertar") return json(await ofertar(context, u, b));
    if (accion === "oferta") return json(await responderOferta(context, u, b));
    if (accion === "chat") return json(await escribirChat(context, u, b));
    throw new Fallo("No existe", 404);
  } catch (e) {
    return json({ error: e instanceof Fallo ? e.message : "Error inesperado: " + e.message }, e.status || 500);
  }
}

// ---------------- lista publica de ligas ----------------
async function listaLigas(env) {
  const ligas = await db.lista(env, "ligas");
  return { ligas: ligas.map((l) => ({ id: l._id, nombre: l.nombre, grupo_fumbbl: l.grupo_fumbbl, admin_nick: l.admin_nick,
    n_managers: l.n_managers || 0, torneos_excluidos: l.torneos_excluidos || [], creada: l.creada,
    archivada: !!l.archivada, temporada_siguiente: l.temporada_siguiente || null, temporada_anterior: l.temporada_anterior || null, desfases: l.desfases || {} })) };
}

// ---------------- consumo (solo superadmin) ----------------
async function verUso(env, u) {
  if (!esSuper(env, u)) throw new Fallo("Solo mapache515", 403);
  // se leen directamente los 7 ultimos dias (sin consultas ordenadas, que en Firestore pueden pedir indices)
  const dias = [];
  for (let i = 0; i < 7; i++) dias.push(new Date(Date.now() - i * 86400e3).toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }).slice(0, 10));
  const docs = await Promise.all(dias.map((d) => db.leer(env, `uso/${d}`).catch(() => null)));
  return { limites: LIMITES, dias: dias.map((dia, i) => docs[i] ? { dia, lecturas: docs[i].lecturas || 0, escrituras: docs[i].escrituras || 0,
    peticiones: docs[i].peticiones || 0, liga: docs[i].liga || {} } : null).filter(Boolean) };
}

// ---------------- quien soy ----------------
const esSuper = (env, u) => u.verificado && u.email && u.email === String(env.SUPERADMIN_EMAIL || "").toLowerCase();

async function yo(env, u) {
  const p = await db.leer(env, `usuarios/${u.uid}`);
  return { uid: u.uid, nick: p ? p.nick : null, superadmin: esSuper(env, u), ligas: (p && p.ligas) || [], avisos_nuevos: (p && p.avisos_nuevos) || 0 };
}

async function perfil(env, u) {
  const p = await db.leer(env, `usuarios/${u.uid}`);
  if (!p) throw new Fallo("Primero elige tu nick");
  return p;
}

// ---------------- registro: nick unico ----------------
async function registro(env, u, b) {
  const nick = String(b.nick || "").trim();
  if (!NICK_OK.test(nick)) throw new Fallo("El nick debe tener entre 2 y 30 caracteres: letras, números, punto, guion o guion bajo");
  if (await db.leer(env, `usuarios/${u.uid}`)) throw new Fallo("Ya tienes nick. Solo mapache515 puede cambiarlo");
  try {
    await db.lote(env, [
      { poner: `nicks/${nick.toLowerCase()}`, datos: { uid: u.uid }, soloSiNoExiste: true },
      { poner: `usuarios/${u.uid}`, datos: { nick, creado: ahoraIso() }, soloSiNoExiste: true },
    ]);
  } catch (e) {
    if (e.status === 409) throw new Fallo("Ese nick ya está cogido");
    throw e;
  }
  return { ok: true, nick };
}

// ---------------- datos publicos de una liga ----------------
async function cargarLiga(env, lid) {
  const liga = await db.leer(env, `ligas/${lid}`);
  if (!liga) throw new Fallo("Esa liga no existe", 404);
  return liga;
}

async function verLiga(env, lid) {
  const liga = await cargarLiga(env, lid);
  const miembros = await db.lista(env, `ligas/${lid}/miembros`);
  return { liga, miembros };
}

// lo que necesita la importacion diaria del PC para calcular la clasificacion
async function exportar(env, lid) {
  const liga = await cargarLiga(env, lid);
  const [miembros, plantillas, movimientos, alineaciones] = await Promise.all([
    db.lista(env, `ligas/${lid}/miembros`), db.lista(env, `ligas/${lid}/plantillas`), db.lista(env, `ligas/${lid}/movimientos`),
    db.lista(env, `ligas/${lid}/alineaciones`)]);
  return { cierres: liga.cierres || {}, canceladas: Object.keys(liga.canceladas || {}).map(Number), ajustes: liga.ajustes, miembros, plantillas, movimientos, alineaciones };
}

// ---------------- historial ----------------
function apunte(lid, u, nick, rol, accionTxt, detalle = "") {
  return { poner: `ligas/${lid}/historial/${db.nuevoId()}`, datos: { fecha: ahoraIso(), uid: u.uid, nick, rol, accion: accionTxt, detalle } };
}

// ---------------- pedir unirse ----------------
async function solicitar(context, u, b) {
  const { env } = context;
  const lid = String(b.liga || "fumbowl");
  const p = await perfil(env, u);
  const liga = await cargarLiga(env, lid);
  if (liga.archivada) throw new Fallo("Esta temporada ya ha terminado. Únete a la nueva temporada desde la pestaña Ligas");
  const prev = await db.leer(env, `ligas/${lid}/miembros/${u.uid}`);
  if (prev && ["pendiente", "aprobado"].includes(prev.estado)) throw new Fallo(prev.estado === "aprobado" ? "Ya estás en esta liga" : "Tu solicitud ya está pendiente");
  if (prev && prev.estado === "expulsado" && !prev.readmitible) throw new Fallo("Fuiste expulsado de esta liga. Solo el admin puede readmitirte");
  const participa = !!b.participa;
  let equipo = null, equipoNombre = null, entrenador = null, aviso = false;
  if (participa) {
    equipo = String(b.equipo_fumbbl || "");
    const equipos = await equiposLiga(context, lid);
    if (!equipos[equipo]) throw new Fallo("Elige tu equipo de la lista");
    equipoNombre = equipos[equipo].nombre;
    entrenador = equipos[equipo].entrenador;
    aviso = String(entrenador || "").toLowerCase() !== p.nick.toLowerCase();
  }
  await db.lote(env, [
    ...((p.ligas || []).includes(lid) ? [] : [{ cambiar: `usuarios/${u.uid}`, datos: { ligas: [...(p.ligas || []), lid] } }]),
    { poner: `ligas/${lid}/miembros/${u.uid}`, datos: { uid: u.uid, nick: p.nick, estado: "pendiente", participa, equipo_fumbbl: equipo,
      equipo_nombre: equipoNombre, entrenador_fumbbl: entrenador, aviso_nick: aviso, solicitud: ahoraIso(), saldo: 0 } },
  ]);
  return { ok: true, aviso_nick: aviso, nombre_liga: liga.nombre };
}

// equipos de la liga (sacados de los partidos importados): id -> {nombre, entrenador}
async function equiposLiga(context, lid) {
  return (await datosServidor(context, lid)).equipos;
}

// ---------------- acciones de admin ----------------
async function admin(context, u, b) {
  const { env } = context;
  const lid = String(b.liga || "fumbowl");
  const liga = await cargarLiga(env, lid);
  if (liga.archivada) throw new Fallo("Esta temporada ya ha terminado: la liga solo se puede consultar");
  const p = await db.leer(env, `usuarios/${u.uid}`);
  const nick = p ? p.nick : u.email;
  const sup = esSuper(env, u);
  const esAdmin = liga.admin_uid === u.uid;
  const esCo = (liga.coadmins || []).includes(u.uid);
  if (!sup && !esAdmin && !esCo) throw new Fallo("No eres admin de esta liga", 403);
  const rol = sup ? "superadmin" : esAdmin ? "admin" : "co-admin";
  const soloAdmin = () => { if (!sup && !esAdmin) throw new Fallo("Solo el admin de la liga puede hacer esto", 403); };
  const a = String(b.accion || "");

  const miembro = async () => {
    const m = await db.leer(env, `ligas/${lid}/miembros/${b.uid}`);
    if (!m) throw new Fallo("Ese manager no existe en la liga");
    return m;
  };

  // fin de la ronda de subasta actual (para sincronizarla con las jornadas). Las siguientes rondas van seguidas desde ahi.
  if (a === "fin_subasta") {
    const fin = new Date(String(b.fin || ""));
    if (isNaN(fin)) throw new Fallo("Fecha no válida");
    if (fin.getTime() < Date.now() + 3600e3) throw new Fallo("La fecha tiene que ser al menos dentro de una hora");
    if (fin.getTime() > Date.now() + 60 * 86400e3) throw new Fallo("Como mucho, dentro de 60 días");
    const nuevo = fin.toISOString();
    const mer = { ...(liga.mercado || {}) };
    const viejo = mer.fin_ronda;
    mer.fin_ronda = nuevo;
    const ops = [];
    // las subastas abiertas de esta ronda (las que no estan en prorroga) pasan a terminar a la misma hora
    if (viejo) for (const s of await db.lista(env, `ligas/${lid}/subastas`)) {
      if (s.fin === viejo && s.fin > new Date().toISOString()) ops.push({ cambiar: `ligas/${lid}/subastas/${s._id}`, datos: { fin: nuevo } });
    }
    const mant = { ...(liga.mant || {}), proximo: nuevo < ((liga.mant || {}).proximo || "9") ? nuevo : (liga.mant || {}).proximo };
    ops.push({ cambiar: `ligas/${lid}`, datos: { mercado: mer, mant } },
      apunte(lid, u, nick, rol, "cambió el fin de la ronda de subasta", `Ahora termina el ${new Date(nuevo).toLocaleString("es-ES", { timeZone: "Europe/Madrid" })} (hora de España). Las siguientes rondas van seguidas desde ahí.`));
    await db.lote(env, ops);
    return { ok: true, fin_ronda: nuevo, subastas: ops.length - 2 };
  }
  // torneos de la liga: quitar / volver a anadir / en que jornada empieza (admin principal y mapache515)
  if (a === "excluir_torneo" || a === "incluir_torneo" || a === "desfase_torneo") {
    soloAdmin();
    const t = Number(b.torneo);
    if (!(t > 0)) throw new Fallo("Torneo no válido");
    if (a === "desfase_torneo") {
      const desde = parseInt(b.desde, 10);
      if (!(desde >= 1 && desde <= 99)) throw new Fallo("Escribe la jornada en la que empieza (1 a 99)");
      await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { desfases: { ...(liga.desfases || {}), [t]: desde - 1 } } },
        apunte(lid, u, nick, rol, `cambió el torneo ${t}: su ronda 1 es la jornada ${desde}`, "Se aplica en la próxima importación.")]);
      return { ok: true };
    }
    const ex = new Set((liga.torneos_excluidos || []).map(Number));
    if (a === "excluir_torneo") ex.add(t); else ex.delete(t);
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { torneos_excluidos: [...ex] } },
      apunte(lid, u, nick, rol, (a === "excluir_torneo" ? "quitó" : "volvió a añadir") + " el torneo " + t,
        a === "excluir_torneo" ? "Sus partidos dejan de contar desde la próxima importación." : "Sus partidos vuelven a contar desde la próxima importación.")]);
    return { ok: true };
  }
  if (a === "aprobar") {
    const m = await miembro();
    if (m.estado !== "pendiente") throw new Fallo("Esa solicitud no está pendiente");
    const r = await repartir(context, lid, liga, m);
    const opsA = [...r.ops, { cambiar: `ligas/${lid}`, datos: { n_managers: (liga.n_managers || 0) + 1 } }, apunte(lid, u, nick, rol, "aprobó a " + m.nick,
      `Reparto de ${r.jugadores.length} jugadores por ${r.coste}k. Presupuesto ${r.presupuesto}k, saldo ${r.saldo}k.`)];
    avisar(context, opsA, m.uid, lid, `Te han aprobado en ${liga.nombre}: has recibido ${r.jugadores.length} jugadores y ${r.saldo}k`, "aprobado");
    await db.lote(env, opsA);
    return { ok: true, ...r, ops: undefined };
  }
  if (a === "rechazar") {
    const m = await miembro();
    if (m.estado !== "pendiente") throw new Fallo("Esa solicitud no está pendiente");
    const opsR = [{ cambiar: `ligas/${lid}/miembros/${b.uid}`, datos: { estado: "rechazado" } }, apunte(lid, u, nick, rol, "rechazó a " + m.nick)];
    avisar(context, opsR, b.uid, lid, `Tu solicitud para unirte a ${liga.nombre} ha sido rechazada`, "rechazado");
    await db.lote(env, opsR);
    return { ok: true };
  }
  if (a === "expulsar") {
    const m = await miembro();
    if (m.estado !== "aprobado") throw new Fallo("Ese manager no está activo");
    if (b.uid === liga.admin_uid) throw new Fallo("No se puede expulsar al admin. Primero cede el puesto");
    const pl = await db.leer(env, `ligas/${lid}/plantillas/${b.uid}`);
    const ops = [{ cambiar: `ligas/${lid}/miembros/${b.uid}`, datos: { estado: "expulsado", saldo: 0, readmitible: false, baja: ahoraIso() } },
      { borrar: `ligas/${lid}/plantillas/${b.uid}` }];
    const mapa = await leerMapa(env, lid);
    const P = { ...mapa.p };
    for (const pid of Object.keys(P)) if (P[pid].uid === b.uid) delete P[pid];
    ops.push(opMapa(lid, mapa, P));
    for (const pid of (pl && pl.jugadores) || []) {
      ops.push({ poner: `ligas/${lid}/movimientos/${db.nuevoId()}`, datos: { pid, de: b.uid, a: null, tipo: "expulsion", precio: 0, fecha: ahoraIso() } });
    }
    const co = (liga.coadmins || []).filter((x) => x !== b.uid);
    if (co.length !== (liga.coadmins || []).length) ops.push({ cambiar: `ligas/${lid}`, datos: { coadmins: co } });
    ops.push({ cambiar: `ligas/${lid}`, datos: { n_managers: Math.max(0, (liga.n_managers || 1) - 1) } });
    await anularOfertas(context, env, lid, ops, { uid: b.uid, pids: (pl && pl.jugadores) || [], motivo: `${m.nick} ha sido expulsado de la liga` });
    ops.push(apunte(lid, u, nick, rol, "expulsó a " + m.nick, `Sus ${((pl && pl.jugadores) || []).length} jugadores quedan libres; su dinero y su clasificación desaparecen.`));
    await db.lote(env, ops);
    return { ok: true };
  }
  if (a === "readmitir") {
    const m = await miembro();
    if (m.estado !== "expulsado") throw new Fallo("Ese manager no está expulsado");
    await db.lote(env, [{ cambiar: `ligas/${lid}/miembros/${b.uid}`, datos: { readmitible: true } },
      apunte(lid, u, nick, rol, "permitió volver a " + m.nick, "Puede pedir unirse otra vez y entrará como manager nuevo.")]);
    return { ok: true };
  }
  if (a === "coadmin_poner" || a === "coadmin_quitar") {
    soloAdmin();
    const m = await miembro();
    let co = new Set(liga.coadmins || []);
    if (a === "coadmin_poner") { if (m.estado !== "aprobado") throw new Fallo("Solo un manager activo puede ser co-admin"); co.add(b.uid); }
    else co.delete(b.uid);
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { coadmins: [...co] } },
      apunte(lid, u, nick, rol, (a === "coadmin_poner" ? "nombró co-admin a " : "quitó de co-admin a ") + m.nick)]);
    return { ok: true };
  }
  if (a === "ceder") {
    soloAdmin();
    const m = await miembro();
    if (m.estado !== "aprobado") throw new Fallo("Solo puedes ceder el puesto a un manager activo");
    const co = (liga.coadmins || []).filter((x) => x !== b.uid);
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { admin_uid: b.uid, admin_nick: m.nick, coadmins: co } },
      apunte(lid, u, nick, rol, "cedió el puesto de admin a " + m.nick)]);
    return { ok: true };
  }
  if (a === "cerrar_jornada" || a === "abrir_jornada") {
    const n = parseInt(b.jornada, 10);
    if (!(n >= 1 && n <= 99)) throw new Fallo("Número de jornada no válido");
    const cierres = { ...(liga.cierres || {}) };
    if (a === "cerrar_jornada") {
      if (cierres[n]) throw new Fallo("Esa jornada ya está cerrada");
      // misma hora que usan las fechas de los partidos de FUMBBL (hora de Madrid)
      cierres[n] = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).replace(" ", "T").slice(0, 16);
    } else {
      if (!cierres[n]) throw new Fallo("Esa jornada no estaba cerrada a mano");
      delete cierres[n];
    }
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { cierres } },
      apunte(lid, u, nick, rol, (a === "cerrar_jornada" ? "cerró" : "reabrió") + " la jornada " + n,
        a === "cerrar_jornada" ? "Los partidos de esa jornada que se jueguen después no puntúan. Se aplica en la próxima importación." : "")]);
    return { ok: true, cierres };
  }
  // cancelar una jornada: no da puntos de clasificacion, ni dinero, ni primas (para empezar el fantasy en ligas ya empezadas)
  if (a === "cancelar_jornada" || a === "restaurar_jornada") {
    const n = parseInt(b.jornada, 10);
    if (!(n >= 1 && n <= 99)) throw new Fallo("Número de jornada no válido");
    const cierres = { ...(liga.cierres || {}) }, canceladas = { ...(liga.canceladas || {}) };
    if (a === "cancelar_jornada") {
      if (canceladas[n]) throw new Fallo("Esa jornada ya está cancelada");
      const ahoraMadrid = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).replace(" ", "T").slice(0, 16);
      canceladas[n] = { fecha: ahoraIso(), cerro: !cierres[n] };   // si no estaba cerrada, se cierra ahora
      if (!cierres[n]) cierres[n] = ahoraMadrid;
    } else {
      if (!canceladas[n]) throw new Fallo("Esa jornada no está cancelada");
      if (canceladas[n].cerro) delete cierres[n];
      delete canceladas[n];
    }
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { cierres, canceladas } },
      apunte(lid, u, nick, rol, (a === "cancelar_jornada" ? "canceló" : "restauró") + " la jornada " + n,
        a === "cancelar_jornada" ? "No cuenta para la clasificación ni da dinero ni primas. Se aplica en la próxima importación." : "Vuelve a contar normalmente desde la próxima importación.")]);
    return { ok: true };
  }
  if (a === "ajuste") {
    // cambia un valor de las reglas: ruta tipo "ingresos.fijo_por_jornada"
    const ruta = String(b.ruta || "").split(".");
    if (ruta.length < 2 || ruta.some((x) => !/^[a-z_0-9]+$/.test(x))) throw new Fallo("Ajuste no válido");
    const ajustes = JSON.parse(JSON.stringify(liga.ajustes || {}));
    // valor de las reglas base (por si la liga se creo antes de que existiera ese ajuste)
    let base = reglasBase;
    for (const k2 of ruta) base = base && typeof base === "object" ? base[k2] : undefined;
    let obj = ajustes;
    for (const k of ruta.slice(0, -1)) {
      if (obj[k] === undefined && base !== undefined) obj[k] = {};
      if (typeof obj[k] !== "object" || obj[k] === null) throw new Fallo("Ajuste no válido");
      obj = obj[k];
    }
    const k = ruta[ruta.length - 1];
    if (k.startsWith("_") || (!(k in obj) && base === undefined)) throw new Fallo("Ese ajuste no existe");
    const antes = k in obj ? obj[k] : base;
    let valor = b.valor;
    if (typeof antes === "number" || antes === null) { valor = valor === "" || valor === null ? null : Number(valor); if (valor !== null && !isFinite(valor)) throw new Fallo("Tiene que ser un número"); }
    else if (typeof antes === "boolean") valor = valor === true || valor === "true";
    else if (Array.isArray(antes)) { valor = String(valor).split(/[,; ]+/).filter(Boolean).map(Number); if (valor.some((x) => !isFinite(x))) throw new Fallo("Tienen que ser números separados por comas"); }
    else throw new Fallo("Ese ajuste no se puede cambiar desde aquí");
    obj[k] = valor;
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { ajustes } },
      apunte(lid, u, nick, rol, "cambió el ajuste " + ruta.join("."), `de ${JSON.stringify(antes)} a ${JSON.stringify(valor)}`)]);
    return { ok: true };
  }
  if (a === "borrar_mensaje") {
    const msg = await db.leer(env, `ligas/${lid}/chat/${b.id}`);
    if (!msg) throw new Fallo("Ese mensaje ya no existe");
    await db.lote(env, [{ borrar: `ligas/${lid}/chat/${b.id}` }, apunte(lid, u, nick, rol, "borró un mensaje de " + msg.nick + " en el chat", msg.texto.slice(0, 120))]);
    return { ok: true };
  }
  if (a === "nick") {
    if (!sup) throw new Fallo("Solo mapache515 puede cambiar nicks", 403);
    return cambiarNick(env, lid, u, nick, b.uid, b.nick);
  }
  throw new Fallo("Acción desconocida");
}

async function cambiarNick(env, lid, u, nickSuper, uid, nuevo) {
  nuevo = String(nuevo || "").trim();
  if (!NICK_OK.test(nuevo)) throw new Fallo("Nick no válido");
  const p = await db.leer(env, `usuarios/${uid}`);
  if (!p) throw new Fallo("Ese usuario no existe");
  const ops = [{ poner: `nicks/${nuevo.toLowerCase()}`, datos: { uid }, soloSiNoExiste: p.nick.toLowerCase() !== nuevo.toLowerCase() },
    { cambiar: `usuarios/${uid}`, datos: { nick: nuevo } }];
  if (p.nick.toLowerCase() !== nuevo.toLowerCase()) ops.push({ borrar: `nicks/${p.nick.toLowerCase()}` });
  // el nick tambien aparece en cada liga donde esta
  const ligas = await db.lista(env, "ligas");
  for (const l of ligas) {
    const m = await db.leer(env, `ligas/${l._id}/miembros/${uid}`);
    if (!m) continue;
    ops.push({ cambiar: `ligas/${l._id}/miembros/${uid}`, datos: { nick: nuevo } });
    if (l.admin_uid === uid) ops.push({ cambiar: `ligas/${l._id}`, datos: { admin_nick: nuevo } });
    ops.push(apunte(l._id, u, nickSuper, "superadmin", `cambió el nick de ${p.nick} a ${nuevo}`));
  }
  try { await db.lote(env, ops); } catch (e) { if (e.status === 409) throw new Fallo("Ese nick ya está cogido"); throw e; }
  return { ok: true };
}

// ---------------- reparto al aprobar ----------------
async function repartir(context, lid, liga, m) {
  const { env } = context;
  const aj = liga.ajustes || reglasBase;
  const jugadores = (await datosServidor(context, lid)).J;
  const [miembros, mapa, plantillas] = await Promise.all([
    db.lista(env, `ligas/${lid}/miembros`), leerMapa(env, lid), db.lista(env, `ligas/${lid}/plantillas`)]);
  const ocupados = new Set(Object.keys(mapa.p));
  const coste = (pid) => ((jugadores[pid] && jugadores[pid].coste) || 0) / 1000;

  // presupuesto: 1000k si no hay nadie; si no, el del manager con menos saldo + valor de plantilla
  const activos = miembros.filter((x) => x.estado === "aprobado");
  let presupuesto = Number(aj.plantilla.presupuesto_inicial) || 1000;
  if (activos.length) {
    const pl = Object.fromEntries(plantillas.map((x) => [x._id, x.jugadores || []]));
    presupuesto = Math.min(...activos.map((x) => (x.saldo || 0) + (pl[x.uid] || []).reduce((s, pid) => s + coste(pid), 0)));
    presupuesto = Math.floor(presupuesto * 10) / 10;
  }
  const n = Number(aj.plantilla.jugadores_reparto_inicial) || 11;
  const maxEq = Number(aj.plantilla.maximo_mismo_equipo) || 3;
  const maxPropio = m.participa ? Number(aj.plantilla.maximo_de_tu_propio_equipo || 0) : Infinity;
  const libres = Object.entries(jugadores)
    .filter(([pid, j]) => j.estado === "activo" && FICHABLES.has(j.tipo) && !ocupados.has(pid) && coste(pid) > 0)
    .map(([pid, j]) => ({ pid, equipo: String(j.equipo), coste: coste(pid) }));
  if (libres.length < n) throw new Fallo("No quedan suficientes jugadores libres para el reparto");

  // al azar puro (como el reparto de la fase 1): se sacan 11 jugadores al azar respetando los limites por equipo
  // y se acepta el primer intento que no supere el presupuesto. Puede tocar un equipo muy barato o muy caro.
  const azar = (k) => crypto.getRandomValues(new Uint32Array(1))[0] % k;
  let elegidos = null;
  for (let intento = 0; intento < 3000 && !elegidos; intento++) {
    const usados = new Set(), sel = [], porEq = {};
    let gasto = 0, fallos = 0;
    while (sel.length < n && fallos < 200) {
      const j = libres[azar(libres.length)];
      const tope = m.participa && j.equipo === String(m.equipo_fumbbl) ? Math.min(maxEq, maxPropio) : maxEq;
      if (usados.has(j.pid) || (porEq[j.equipo] || 0) >= tope) { fallos++; continue; }
      usados.add(j.pid); sel.push(j); porEq[j.equipo] = (porEq[j.equipo] || 0) + 1; gasto += j.coste;
    }
    if (sel.length === n && gasto <= presupuesto + 1e-9) elegidos = sel;
  }
  if (!elegidos) throw new Fallo("No se ha encontrado un reparto que quepa en el presupuesto. Avisa a mapache515");

  const total = Math.round(elegidos.reduce((s, x) => s + x.coste, 0) * 10) / 10;
  const saldo = Math.round((presupuesto - total) * 10) / 10;
  const clas = (await estatico(context, "clasificacion", lid)) || {};
  const cerradas = (clas.jornadas || []).filter((x) => x.cerrada).map((x) => x.n).concat(Object.keys(liga.cierres || {}).map(Number));
  const jornadaAlta = (cerradas.length ? Math.max(...cerradas) : 0) + 1;
  const fecha = ahoraIso();
  const pids = elegidos.map((x) => x.pid);
  const ops = [
    { cambiar: `ligas/${lid}/miembros/${m.uid}`, datos: { estado: "aprobado", saldo, saldo_inicial: presupuesto, coste_reparto: total, jornada_alta: jornadaAlta, alta: fecha } },
    { poner: `ligas/${lid}/plantillas/${m.uid}`, datos: { jugadores: pids, convocados: pids.slice(0, 11) } },
    { poner: `ligas/${lid}/alineaciones/${db.nuevoId()}`, datos: { uid: m.uid, convocados: pids.slice(0, 11), fecha } },
  ];
  const P = { ...mapa.p };
  for (const pid of pids) {
    // los jugadores del reparto no llegan protegidos
    P[pid] = { uid: m.uid, desde: fecha, blindaje: 0, protegido_hasta: null, origen: "reparto" };
    ops.push({ poner: `ligas/${lid}/movimientos/${db.nuevoId()}`, datos: { pid, de: null, a: m.uid, tipo: "reparto", precio: coste(pid), fecha } });
  }
  ops.push(opMapa(lid, mapa, P));
  return { ops, jugadores: pids, coste: total, presupuesto, saldo, jornada_alta: jornadaAlta };
}

// ---------------- superadmin: crear liga ----------------
async function superadmin(context, u, b) {
  const { env } = context;
  if (!esSuper(env, u)) throw new Fallo("Solo mapache515", 403);
  const p = await perfil(env, u);
  if (b.accion === "crear_liga") {
    const nombre = String(b.nombre || "").trim().slice(0, 60);
    const grupo = Number(b.grupo);
    if (!(grupo > 0)) throw new Fallo("Escribe el código del grupo de FUMBBL (el número que aparece en la dirección del grupo)");
    if (!nombre) throw new Fallo("Escribe el nombre de la liga");
    let lid = String(b.id || nombre).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
    if (lid.length < 3) lid = "liga-" + grupo;
    const existentes = await db.lista(env, "ligas");
    if (existentes.some((l) => Number(l.grupo_fumbbl) === grupo && !l.archivada)) throw new Fallo("Ya hay una liga con ese código de FUMBBL");
    if (existentes.some((l) => l._id === lid)) lid = lid.slice(0, 24) + "-" + grupo;
    b.nombre = nombre; b.grupo = grupo;
    const ajustes = JSON.parse(JSON.stringify(reglasBase));
    delete ajustes.liga_fumbowl; delete ajustes._info; delete ajustes.administracion;
    try {
      await db.lote(env, [{ poner: `ligas/${lid}`, soloSiNoExiste: true, datos: { nombre: String(b.nombre || lid), grupo_fumbbl: Number(b.grupo) || null,
        admin_uid: u.uid, admin_nick: p.nick, coadmins: [], cierres: b.cierres || {}, ajustes, creada: ahoraIso(), n_managers: 0, torneos_excluidos: [] } },
        apunte(lid, u, p.nick, "superadmin", "creó la liga")]);
    } catch (e) { if (e.status === 409) throw new Fallo("Esa liga ya existe"); throw e; }
    return { ok: true, id: lid };
  }
  // Nueva temporada: la liga actual queda archivada (solo consulta) y se crea otra liga nueva con el mismo grupo de FUMBBL,
  // las mismas reglas y el mismo admin, sin managers ni dinero. Los torneos de la temporada anterior no entran en la nueva.
  if (b.accion === "nueva_temporada") {
    const lid = String(b.liga || "");
    const vieja = await cargarLiga(env, lid);
    if (vieja.archivada) throw new Fallo("Esa temporada ya está terminada");
    const nombre = String(b.nombre || "").trim().slice(0, 60);
    if (!nombre) throw new Fallo("Escribe el nombre de la nueva temporada");
    let nid = nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
    if (nid.length < 3) nid = lid + "-nueva";
    const existentes = await db.lista(env, "ligas");
    while (existentes.some((l) => l._id === nid)) nid = nid.slice(0, 26) + "-" + Math.floor(Math.random() * 900 + 100);
    const estadoViejo = (await estatico(context, "estado", lid)) || {};
    const anteriores = new Set([...(vieja.torneos_excluidos || []), ...((estadoViejo.torneos || []).map((t) => t.id))].map(Number).filter((x) => x > 0));
    const miembros = (await db.lista(env, `ligas/${lid}/miembros`)).filter((x) => x.estado === "aprobado");
    const ahora = ahoraIso();
    const ops = [
      { poner: `ligas/${nid}`, soloSiNoExiste: true, datos: { nombre, grupo_fumbbl: vieja.grupo_fumbbl || null, admin_uid: vieja.admin_uid, admin_nick: vieja.admin_nick,
        coadmins: vieja.coadmins || [], cierres: {}, canceladas: {}, ajustes: vieja.ajustes || {}, creada: ahora, n_managers: 0,
        torneos_excluidos: [...anteriores], temporada_anterior: lid } },
      { cambiar: `ligas/${lid}`, datos: { archivada: true, archivada_fecha: ahora, temporada_siguiente: nid } },
      apunte(lid, u, p.nick, "superadmin", "terminó la temporada", `Nueva temporada: ${nombre}. Esta liga queda solo para consulta.`),
      apunte(nid, u, p.nick, "superadmin", "empezó la nueva temporada", `Viene de ${vieja.nombre}. Mismas reglas y mismo admin; los managers tienen que volver a pedir unirse.`),
    ];
    for (const mb of miembros) avisar(context, ops, mb._id, nid, `Empieza la nueva temporada de ${vieja.nombre}: ${nombre}. Entra en la pestaña Ligas y pide unirte`, "liga");
    try { await db.lote(env, ops); } catch (e) { if (e.status === 409) throw new Fallo("Ya existe una liga con ese nombre"); throw e; }
    return { ok: true, id: nid };
  }
  // jornada en la que empieza un torneo (p. ej. playoffs: detras de la ultima jornada de la liga regular)
  if (b.accion === "desfase_torneo") {
    const lid = String(b.liga || "");
    const liga = await cargarLiga(env, lid);
    const t = Number(b.torneo), desde = parseInt(b.desde, 10);
    if (!(t > 0) || !(desde >= 1 && desde <= 99)) throw new Fallo("Escribe la jornada en la que empieza (1 a 99)");
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { desfases: { ...(liga.desfases || {}), [t]: desde - 1 } } },
      apunte(lid, u, p.nick, "superadmin", `cambió el torneo ${t}: su ronda 1 es la jornada ${desde}`, "Se aplica en la próxima importación.")]);
    return { ok: true };
  }
  if (b.accion === "excluir_torneo" || b.accion === "incluir_torneo") {
    const lid = String(b.liga || "");
    const liga = await cargarLiga(env, lid);
    const t = Number(b.torneo);
    const ex = new Set((liga.torneos_excluidos || []).map(Number));
    if (b.accion === "excluir_torneo") ex.add(t); else ex.delete(t);
    await db.lote(env, [{ cambiar: `ligas/${lid}`, datos: { torneos_excluidos: [...ex] } },
      apunte(lid, u, p.nick, "superadmin", (b.accion === "excluir_torneo" ? "quitó" : "volvió a añadir") + " el torneo " + t, "Se aplica en la próxima importación.")]);
    return { ok: true };
  }
  throw new Fallo("Acción desconocida");
}
