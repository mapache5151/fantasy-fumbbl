"""Importacion diaria del FUMBBL Fantasy.
1) Lee el calendario de los torneos de la liga y descarga las repeticiones de los partidos nuevos.
2) Guarda lo que hizo cada jugador en cada partido (web/datos/partidos.json) y los jugadores (jugadores.json).
3) Marca muertos y despedidos.
4) Calcula la clasificacion, los ingresos y las primas de los managers (clasificacion.json).
"""
import datetime
import json
import os
import sys
import time
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fantasy as F  # noqa: E402

AHORA = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
informe = [f"Importacion: {AHORA}"]


def log(t):
    print(t, flush=True)
    informe.append(t)


def primas(puntos, ing):
    """Primas por puesto en la jornada. Las primas no se acumulan: si a un puesto le tocan una prima de arriba y otra
    de abajo (pasa con pocos managers), se cobra solo la mayor. Los empatados se reparten las primas de los puestos que ocupan."""
    n = len(puntos)
    por_puesto = [0.0] * n
    for i, v in enumerate(ing.get("primas_primeros", [])):
        if i < n:
            por_puesto[i] = max(por_puesto[i], v)
    for i, v in enumerate(ing.get("primas_ultimos", [])):
        if i < n:
            por_puesto[n - 1 - i] = max(por_puesto[n - 1 - i], v)
    orden = sorted(range(n), key=lambda m: -puntos[m])
    res = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j + 1 < n and puntos[orden[j + 1]] == puntos[orden[i]]:
            j += 1
        bote = sum(por_puesto[i:j + 1]) / (j - i + 1)
        for k in range(i, j + 1):
            res[orden[k]] = bote
        i = j + 1
    return res


def importar_partidos(R, partidos, jugadores):
    liga = R["liga_fumbowl"]
    nombres = dict(liga.get("nombres") or {})
    if not nombres:
        for t in F.get(f"{F.API}/group/tournaments/{liga['grupo_fumbbl']}") or []:
            if isinstance(t, dict):
                nombres[t.get("id")] = t.get("name")
    calendario = defaultdict(lambda: [0, 0])   # ronda -> [jugados, total]
    # torneos que se suman despues (p. ej. playoffs en el mismo grupo): sus rondas van detras de las jornadas que ya habia
    desf = {int(k): int(v) for k, v in (liga.get("desfases") or {}).items()}
    nuevos = 0
    for tid in liga["temporada_2026_torneos"]:
        cal = F.get(f"{F.API}/tournament/schedule/{tid}") or []
        for m in cal:
            ronda_t = m.get("round")
            ronda = ronda_t + desf.get(int(tid), 0) if isinstance(ronda_t, int) else ronda_t
            res = m.get("result") or {}
            calendario[ronda][1] += 1
            if not res.get("id"):
                continue
            calendario[ronda][0] += 1
            mid = str(res["id"])
            if mid in partidos:
                continue
            rid = res.get("replayId") or (F.get(f"{F.API}/match/get/{mid}") or {}).get("replayId")
            rep = F.repeticion(rid) if rid else None
            if not rep:
                log(f"  ! partido {mid}: sin repeticion, se reintentara manana")
                continue
            jug, detalle, resumen = F.leer_partido(rep, R)
            g = rep.get("game", {})
            partidos[mid] = {"torneo": tid, "division": nombres.get(tid, str(tid)), "ronda": ronda, "ronda_torneo": ronda_t,
                             "fecha": str(g.get("finished") or g.get("started") or "")[:16], "replay": rid,
                             "local": resumen["local"], "visitante": resumen["visitante"], "detalle": detalle}
            fecha = partidos[mid]["fecha"]
            for pid, v in jug.items():
                if pid not in jugadores:
                    jugadores[pid] = dict(v, division=nombres.get(tid, str(tid)), estado="activo", datos_de=fecha)
                elif fecha >= jugadores[pid].get("datos_de", ""):
                    # el partido mas reciente manda: atributos, habilidades, subidas y coste actuales
                    for k in ("ma", "st", "ag", "pa", "av", "habilidades", "lesiones", "subidas", "coste", "posicion", "nombre",
                              "icono", "icono_fila", "icono_filas", "entrenador", "equipo_nombre"):
                        if k in v:
                            jugadores[pid][k] = v[k]
                    jugadores[pid]["datos_de"] = fecha
            for pid in resumen.get("pierden_proximo", []):
                if pid in jugadores and isinstance(ronda, int):
                    jugadores[pid]["pierde_jornada"] = max(jugadores[pid].get("pierde_jornada") or 0, ronda + 1)
                    jugadores[pid]["pierde_jornadas"] = sorted(set(jugadores[pid].get("pierde_jornadas") or []) | {ronda + 1})
            for pid in resumen["muertos"]:
                if pid in jugadores:
                    jugadores[pid]["estado"] = "muerto"
                    jugadores[pid]["baja_en"] = mid
            nuevos += 1
            if nuevos % 10 == 0:
                print(f"  ... {nuevos} partidos nuevos", flush=True)
    # si cambia el desfase de un torneo, los partidos ya importados se recolocan en su jornada
    for p in partidos.values():
        if "ronda_torneo" not in p:
            p["ronda_torneo"] = p.get("ronda")
        if isinstance(p["ronda_torneo"], int):
            p["ronda"] = p["ronda_torneo"] + desf.get(int(p.get("torneo") or 0), 0)
    log(f"Partidos nuevos importados: {nuevos} (total {len(partidos)})")
    return {str(r): {"jugados": c[0], "total": c[1]} for r, c in sorted(calendario.items(), key=lambda x: (x[0] is None, x[0]))}


def marcar_despedidos(jugadores):
    equipos = sorted({v["equipo"] for v in jugadores.values()})
    despedidos = 0
    for tid in equipos:
        t = F.get(f"{F.API}/team/get/{tid}")
        if not isinstance(t, dict):
            continue
        for p in t.get("firedPlayers") or []:
            pid = str(p.get("id") if isinstance(p, dict) else p)
            if pid in jugadores and jugadores[pid]["estado"] == "activo":
                jugadores[pid]["estado"] = "despedido"
                despedidos += 1
    log(f"Equipos revisados: {len(equipos)}, despedidos nuevos: {despedidos}")


WEB = "https://fantasy-fumbbl.pages.dev"


def datos_de_la_web(liga="fumbowl"):
    """Managers, plantillas, traspasos, cierres y ajustes guardados en la base de datos (fase 2).
    Devuelve None si la liga aun no esta creada en la web."""
    try:
        d = F.get(f"{WEB}/api/exportar?l={liga}")
    except Exception:  # noqa: BLE001
        d = None
    return d if isinstance(d, dict) and "miembros" in d else None


def _utc(fecha_madrid):
    """'2026-10-27T22:24' (hora de Madrid, como FUMBBL) -> '2026-10-27T21:24:00Z' para comparar con los traspasos."""
    from zoneinfo import ZoneInfo
    try:
        d = datetime.datetime.strptime(fecha_madrid[:16], "%Y-%m-%dT%H:%M").replace(tzinfo=ZoneInfo("Europe/Madrid"))
    except (ValueError, TypeError):
        return ""
    return d.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def clasificacion(R, partidos, jugadores, calendario, web=None):
    if web:
        # fase 2: los managers vienen de la web. Las reglas de puntos e ingresos son las que ha puesto el admin.
        for k in ("puntos", "ingresos"):
            if isinstance((web.get("ajustes") or {}).get(k), dict):
                R[k] = web["ajustes"][k]
        pl = {p["_id"]: p for p in web.get("plantillas", [])}
        managers = {}
        for m in web["miembros"]:
            if m.get("estado") != "aprobado":
                continue
            managers[m["nick"]] = {"uid": m["uid"], "equipo_fumbbl": m.get("equipo_nombre"), "saldo_inicial": m.get("saldo") or 0,
                                   "saldo_inicial_real": m.get("saldo_inicial"), "jornada_alta": m.get("jornada_alta", 1),
                                   "jugadores": (pl.get(m["uid"]) or {}).get("jugadores", [])}
        # de quien era cada jugador en cada momento
        historia = defaultdict(list)
        for mv in sorted(web.get("movimientos", []), key=lambda x: x.get("fecha") or ""):
            historia[mv["pid"]].append((mv.get("fecha") or "", mv.get("a")))
        uid_a_nick = {v["uid"]: n for n, v in managers.items()}
        titulares = int(((web.get("ajustes") or {}).get("plantilla") or {}).get("titulares") or 11)
        alins = defaultdict(list)   # uid -> [(jornada o 0, fecha, convocados)]
        for a in web.get("alineaciones", []):
            alins[a["uid"]].append((int(a.get("jornada") or 0), a.get("fecha") or "", a.get("convocados") or []))
        candidatos = defaultdict(set)   # uid -> jugadores que ha tenido alguna vez
        for pid, h in historia.items():
            for _, a in h:
                if a:
                    candidatos[a].add(pid)
        muerte = {}   # pid -> momento (UTC) del partido en que murio
        for pid, j in jugadores.items():
            if j.get("estado") == "muerto" and j.get("baja_en") in partidos:
                muerte[pid] = _utc(partidos[j["baja_en"]].get("fecha") or "")

        def dueno_uid(pid, f):
            quien = None
            for cuando, a in historia.get(pid, []):
                if cuando <= f:
                    quien = a
            return quien

        def dueno(pid, fecha):
            return uid_a_nick.get(dueno_uid(pid, _utc(fecha)))

        cache_xi = {}

        def once(uid, fecha, ronda):
            """Los que puntuan para el manager en un partido de esa jornada: su convocatoria para la jornada
            (la ultima guardada antes del partido; si no hizo una, la de la jornada anterior mas cercana),
            quitando los que ya no son suyos o han muerto, y completando hasta 11 con sus suplentes de mas valor."""
            f = _utc(fecha)
            r = int(ronda or 0)
            if (uid, f, r) in cache_xi:
                return cache_xi[(uid, f, r)]
            conv, mejor = [], None
            for jor, cuando, c in alins.get(uid, []):
                if jor <= r and cuando <= f and (mejor is None or (jor, cuando) > mejor):
                    mejor, conv = (jor, cuando), c
            # no valen: los que ya no son suyos, los muertos y los lesionados que se pierden esta jornada
            valido = lambda p: (dueno_uid(p, f) == uid and not (p in muerte and muerte[p] < f)
                                and r not in (jugadores.get(p, {}).get("pierde_jornadas") or []))
            xi = [p for p in conv if valido(p)][:titulares]
            if len(xi) < titulares:
                banca = sorted((p for p in candidatos[uid] if p not in xi and valido(p)),
                               key=lambda p: -(jugadores.get(p, {}).get("coste") or 0))
                xi += banca[:titulares - len(xi)]
            cache_xi[(uid, f, r)] = set(xi)
            return cache_xi[(uid, f, r)]
    else:
        once = None
        plantillas = F.cargar_json(os.path.join(F.DATOS, "plantillas.json"), {"managers": {}})
        activos = {m["nombre"] for m in (F.cargar_json(os.path.join(F.RAIZ, "config", "managers.json"), []) or [])}
        managers = {n: v for n, v in plantillas.get("managers", {}).items() if n in activos}
        dueno = None
    ing = R["ingresos"]
    primera = R["liga_fumbowl"].get("primera_jornada_que_puntua", 1)
    a_mano = R["liga_fumbowl"].get("jornadas_cerradas_a_mano", [])
    # jornadas cerradas por el admin: {ronda: fecha de cierre}. Los partidos de esa ronda jugados
    # despues del cierre no puntuan (asi no cambian ingresos ni primas ya cobrados).
    cierres = {str(r): None for r in a_mano} if isinstance(a_mano, list) else {str(k): v for k, v in a_mano.items()}
    canceladas = set()
    if web:
        cierres.update({str(k): v for k, v in (web.get("cierres") or {}).items()})
        # jornadas canceladas por el admin: no dan puntos de clasificacion, ni dinero, ni primas
        canceladas = {str(n) for n in (web.get("canceladas") or [])}

    # puntos de cada jugador por jornada (y, en la fase 2, para el manager que lo tenia ese dia)
    pj = defaultdict(lambda: defaultdict(float))
    pm = defaultdict(lambda: defaultdict(float))   # manager -> jornada -> puntos
    puntuaron = defaultdict(lambda: defaultdict(list))   # manager -> jornada -> jugadores que contaron
    for p in partidos.values():
        cierre = cierres.get(str(p["ronda"]))
        if cierre and str(p.get("fecha") or "") > cierre:
            continue
        for pid, det in p["detalle"].items():
            v = F.puntos(det, R)
            pj[pid][str(p["ronda"])] += v
            if dueno:
                n = dueno(pid, p.get("fecha") or "")
                if n and pid in once(managers[n]["uid"], p.get("fecha") or "", p.get("ronda")):
                    pm[n][str(p["ronda"])] += v
                    puntuaron[n][str(p["ronda"])].append(pid)
    puntos_jugadores = {pid: {r: round(v, 2) for r, v in d.items()} for pid, d in pj.items()}

    jornadas = []
    for r, c in calendario.items():
        if r == "None" or int(r) < primera:
            continue
        jornadas.append({"n": int(r), "jugados": c["jugados"], "total": c["total"],
                         "cerrada": c["jugados"] == c["total"] or str(r) in cierres or str(r) in canceladas,
                         "cancelada": str(r) in canceladas})
    nombres = sorted(managers)
    tabla = {n: {"nombre": n, "equipo_fumbbl": managers[n].get("equipo_fumbbl"), "por_jornada": {}, "ingresos": {},
                 "saldo_inicial": managers[n].get("saldo_inicial", 0), "jornada_alta": managers[n].get("jornada_alta", primera)}
             for n in nombres}
    # saldo negativo (fase 2): puntos al porcentaje indicado en la clasificacion y sin primas; el dinero se cobra entero.
    # Las jornadas ya cerradas conservan la marca que tenian (se guarda en clasificacion.json).
    previo = {m["nombre"]: m.get("negativo", {}) for m in (F.cargar_json(os.path.join(F.DATOS, "clasificacion.json"), {}) or {}).get("managers", [])}
    neg_cfg = ((web or {}).get("ajustes") or {}).get("mercado", {}).get("saldo_negativo", {}) if web else {}
    pct = float(neg_cfg.get("porcentaje_puntos", 50)) / 100 if isinstance(neg_cfg, dict) else 0.5
    acumulado = {n: 0.0 for n in nombres}
    for n in nombres:
        tabla[n]["negativo"] = {}
    for j in jornadas:
        r = str(j["n"])
        pts, pts_clas = [], []
        for n in nombres:
            m = managers[n]
            if j["n"] < m.get("jornada_alta", primera) or j.get("cancelada"):
                p = None
            else:
                p = round(pm[n].get(r, 0) if dueno else sum(puntos_jugadores.get(pid, {}).get(r, 0) for pid in m["jugadores"]), 2)
            if web and p is not None:
                if j["cerrada"] and r in previo.get(n, {}):
                    neg = previo[n][r]
                else:
                    neg = (m.get("saldo_inicial", 0) + acumulado[n]) < 0
                tabla[n]["negativo"][r] = neg
            else:
                neg = False
            tabla[n]["por_jornada"][r] = round(p * pct, 2) if (p is not None and neg) else p
            pts.append(p)
            pts_clas.append(None if p is None else (round(p * pct, 2) if neg else p))
        if j["cerrada"]:
            jugaron = [i for i, p in enumerate(pts) if p is not None]
            con_prima = [i for i in jugaron if not tabla[nombres[i]]["negativo"].get(r)]
            pr = dict(zip(con_prima, primas([pts_clas[i] for i in con_prima], ing)))
            for i in jugaron:
                n = nombres[i]
                tabla[n]["ingresos"][r] = round(ing["fijo_por_jornada"] + ing["por_punto"] * max(pts[i], 0) + pr.get(i, 0), 1)
                acumulado[n] += tabla[n]["ingresos"][r]
    for n in nombres:
        t = tabla[n]
        t["total"] = round(sum(p for p in t["por_jornada"].values() if p is not None), 2)
        t["saldo"] = round(t["saldo_inicial"] + sum(t["ingresos"].values()), 1)
        t["valor_plantilla"] = round(sum(jugadores[pid]["coste"] for pid in managers[n]["jugadores"]
                                         if jugadores.get(pid, {}).get("estado") == "activo") / 1000)
        t["jugadores"] = managers[n]["jugadores"]
        t["puntuaron"] = {r: sorted(set(v)) for r, v in puntuaron[n].items() if int(r) >= t["jornada_alta"] and r not in canceladas}
    orden = sorted(tabla.values(), key=lambda t: -t["total"])
    for i, t in enumerate(orden, 1):
        t["puesto"] = i
    return {"actualizado": AHORA, "liga": R["liga_fumbowl"].get("nombre", "Fumbowl"),
            "jornadas": jornadas, "managers": orden, "origen": "web" if web else "fichero"}, puntos_jugadores


def descargar_iconos(jugadores):
    """Baja una sola vez cada icono de FUMBBL (usados con permiso) a web/iconos, para servirlos desde nuestra web."""
    carpeta = os.path.join(F.RAIZ, "web", "iconos")
    os.makedirs(carpeta, exist_ok=True)
    faltan = sorted({j["icono"] for j in jugadores.values() if j.get("icono")} - {f.split(".")[0] for f in os.listdir(carpeta)})
    nuevos = 0
    for ic in faltan:
        datos = F.get(f"https://cdn.fumbbl.com/i/{ic}", binario=True)
        if datos and datos[:4] in (b"GIF8", b"\x89PNG") or (datos and datos[:3] == b"\xff\xd8\xff"):
            with open(os.path.join(carpeta, f"{ic}.png"), "wb") as f:
                f.write(datos)
            nuevos += 1
        time.sleep(0.2)   # sin agobiar a FUMBBL
    if faltan:
        log(f"Iconos nuevos descargados: {nuevos} de {len(faltan)}")


def resumen_servidor(partidos, jugadores):
    """Fichero pequeño para el servidor de la web (que tiene muy poco tiempo de calculo por peticion):
    precio, tipo, estado y equipo de cada jugador; cuando murio; quien ha jugado cada jornada; equipos de la liga."""
    jug = {pid: [round((j.get("coste") or 0) / 1000, 1), j.get("tipo"), j.get("estado"), str(j.get("equipo")), j.get("nombre"), j.get("equipo_nombre")]
           for pid, j in jugadores.items()}
    muertes = {pid: _utc(partidos[j["baja_en"]].get("fecha") or "") for pid, j in jugadores.items()
               if j.get("estado") == "muerto" and j.get("baja_en") in partidos}
    jugados = defaultdict(set)
    equipos = {}
    for p in partidos.values():
        jugados[str(p["ronda"])].update(p["detalle"].keys())
        for lado in ("local", "visitante"):
            e = p.get(lado) or {}
            if e.get("id"):
                equipos[str(e["id"])] = {"nombre": e.get("nombre"), "entrenador": e.get("entrenador")}
    return {"jug": jug, "muertes": muertes, "jugados": {r: sorted(v) for r, v in jugados.items()}, "equipos": equipos}


def ligas_de_la_web():
    """Ligas creadas en la web (multiliga). None si no se puede leer."""
    try:
        d = F.get(f"{WEB}/api/ligas")
    except Exception:  # noqa: BLE001
        d = None
    return d.get("ligas") if isinstance(d, dict) and isinstance(d.get("ligas"), list) else None


def migrar_datos_antiguos():
    """Antes los datos de Fumbowl estaban en web/datos/; ahora cada liga tiene su carpeta web/datos/<liga>/."""
    base = os.path.join(F.RAIZ, "web", "datos")
    destino = os.path.join(base, "fumbowl")
    if os.path.exists(os.path.join(base, "partidos.json")) and not os.path.exists(os.path.join(destino, "partidos.json")):
        os.makedirs(destino, exist_ok=True)
        for f in os.listdir(base):
            if f.endswith(".json"):
                os.replace(os.path.join(base, f), os.path.join(destino, f))
        log("Datos de Fumbowl movidos a web/datos/fumbowl/")


def config_liga(R, lg):
    """Torneos que se importan de una liga: los guardados + los que esten en marcha en el grupo de FUMBBL,
    menos los que el superadmin haya quitado. La primera vez se cogen los que no estan terminados."""
    lid = lg["id"]
    base = R.get("liga_fumbowl", {}) if lid == "fumbowl" else {}
    carpeta = os.path.join(F.RAIZ, "web", "datos", lid)
    guardada = F.cargar_json(os.path.join(carpeta, "config.json"), {}) or {}
    grupo = lg.get("grupo_fumbbl") or base.get("grupo_fumbbl")
    info = {}
    for t in F.get(f"{F.API}/group/tournaments/{grupo}") or []:
        if isinstance(t, dict) and t.get("id"):
            info[t["id"]] = {"nombre": t.get("name"), "estado": t.get("status"), "tipo": t.get("type")}
    torneos = set(guardada.get("torneos") or base.get("temporada_2026_torneos") or [])
    en_marcha = {tid for tid, v in info.items() if v["estado"] != "Completed"}
    # Torneos que aparecen con la temporada ya empezada (p. ej. playoffs): sus jornadas van detras de las que ya hay.
    # El desfase se fija la primera vez y mapache515 puede cambiarlo desde la web.
    desf = {int(k): int(v) for k, v in (guardada.get("desfases") or {}).items()}
    excluidos = {int(x) for x in (lg.get("torneos_excluidos") or [])}
    conocidos = set(guardada.get("conocidos") or guardada.get("torneos") or []) | torneos | excluidos   # todos los que ya se habian visto
    if guardada.get("torneos"):
        cal = F.cargar_json(os.path.join(carpeta, "calendario.json"), {}) or {}
        ultima = max([int(r) for r in cal if str(r).lstrip("-").isdigit()] or [0])
        for t in en_marcha - conocidos:
            desf.setdefault(int(t), ultima)
            log(f"  Torneo nuevo {t} ({(info.get(t) or {}).get('nombre')}): sus jornadas empiezan en la {ultima + 1}")
    torneos |= en_marcha
    torneos -= excluidos
    conocidos |= en_marcha
    desf.update({int(k): int(v) for k, v in (lg.get("desfases") or {}).items()})   # lo que haya puesto mapache515 en la web
    cfg = {"nombre": lg.get("nombre") or base.get("nombre") or lid, "grupo_fumbbl": grupo,
           "temporada_2026_torneos": sorted(torneos), "nombres": {tid: v["nombre"] for tid, v in info.items()},
           "primera_jornada_que_puntua": base.get("primera_jornada_que_puntua", 1),
           "jornadas_cerradas_a_mano": base.get("jornadas_cerradas_a_mano", []), "desfases": desf}
    os.makedirs(carpeta, exist_ok=True)
    F.guardar_json(os.path.join(carpeta, "config.json"), {"grupo": grupo, "torneos": sorted(torneos), "conocidos": sorted(conocidos), "desfases": {str(k): v for k, v in desf.items()}})
    return cfg, info


def procesar_liga(R_base, lg):
    lid = lg["id"]
    R = json.loads(json.dumps(R_base))
    F.DATOS = os.path.join(F.RAIZ, "web", "datos", lid)
    os.makedirs(F.DATOS, exist_ok=True)
    log(f"===== Liga {lid}")
    cfg, info = config_liga(R, lg)
    if not cfg["temporada_2026_torneos"]:
        log("  ! no hay torneos en marcha en ese grupo de FUMBBL")
    R["liga_fumbowl"] = cfg
    partidos = F.cargar_json(os.path.join(F.DATOS, "partidos.json"), {})
    jugadores = F.cargar_json(os.path.join(F.DATOS, "jugadores.json"), {})
    if "--reprocesar" in sys.argv:
        # recalcula todos los partidos con el codigo actual (las repeticiones ya estan descargadas)
        # se rehacen tambien los datos de los jugadores (coste, etc.); solo se conservan los despedidos
        partidos = {}
        despedidos = {pid for pid, v in jugadores.items() if v.get("estado") == "despedido"}
        jugadores.clear()
        log("Reprocesando todos los partidos desde cero")
    ok = True
    try:
        calendario = importar_partidos(R, partidos, jugadores)
        if "--reprocesar" in sys.argv:
            for pid in despedidos:
                if pid in jugadores and jugadores[pid].get("estado") == "activo":
                    jugadores[pid]["estado"] = "despedido"
        if "--sin-despedidos" not in sys.argv:
            marcar_despedidos(jugadores)
    except Exception as e:  # noqa: BLE001
        ok = False
        log(f"FALLO al importar: {e}")
        calendario = {}
    try:
        descargar_iconos(jugadores)
    except Exception as e:  # noqa: BLE001
        log(f"  ! no se pudieron bajar los iconos: {e}")
    F.guardar_json(os.path.join(F.DATOS, "partidos.json"), partidos)
    F.guardar_json(os.path.join(F.DATOS, "jugadores.json"), jugadores)
    if calendario:
        F.guardar_json(os.path.join(F.DATOS, "calendario.json"), calendario)
    cal = calendario or F.cargar_json(os.path.join(F.DATOS, "calendario.json"), {})
    web = datos_de_la_web(lid)
    log("Managers leidos de la web: " + (str(sum(1 for m in web["miembros"] if m.get("estado") == "aprobado")) if web else "la liga aun no esta creada en la web"))
    clas, pts = clasificacion(R, partidos, jugadores, cal, web)
    F.guardar_json(os.path.join(F.DATOS, "clasificacion.json"), clas)
    F.guardar_json(os.path.join(F.DATOS, "servidor.json"), resumen_servidor(partidos, jugadores))
    F.guardar_json(os.path.join(F.DATOS, "puntos_jugadores.json"), pts)
    F.guardar_json(os.path.join(F.DATOS, "estado.json"), {
        "actualizado": AHORA, "partidos": len(partidos), "jugadores": len(jugadores), "managers": len(clas["managers"]),
        "torneos": [{"id": tid, "nombre": (info.get(tid) or {}).get("nombre") or cfg["nombres"].get(tid, str(tid)),
                     "estado": (info.get(tid) or {}).get("estado"), "desde": cfg["desfases"].get(int(tid), 0) + 1} for tid in cfg["temporada_2026_torneos"]],
        "excluidos": lg.get("torneos_excluidos") or [], "ok": ok})
    log(f"Jugadores: {len(jugadores)} | managers en la clasificacion: {len(clas['managers'])}")
    return ok


def main():
    R = F.reglas()
    migrar_datos_antiguos()
    ligas = ligas_de_la_web()
    if not ligas:
        log("No se pudo leer la lista de ligas de la web: se importa solo Fumbowl")
        ligas = [{"id": "fumbowl"}]
    ok = True
    for lg in ligas:
        if lg.get("archivada"):
            continue   # temporada terminada: sus datos se quedan como estaban
        try:
            ok = procesar_liga(R, lg) and ok
        except Exception as e:  # noqa: BLE001
            ok = False
            log(f"FALLO en la liga {lg.get('id')}: {e}")
    os.makedirs(os.path.join(F.RAIZ, "registro"), exist_ok=True)
    with open(os.path.join(F.RAIZ, "registro", "ultima_ejecucion.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(informe) + "\n")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
