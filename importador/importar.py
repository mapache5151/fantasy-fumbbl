"""Importacion diaria del FUMBBL Fantasy.
1) Lee el calendario de los torneos de la liga y descarga las repeticiones de los partidos nuevos.
2) Guarda lo que hizo cada jugador en cada partido (web/datos/partidos.json) y los jugadores (jugadores.json).
3) Marca muertos y despedidos.
4) Calcula la clasificacion, los ingresos y las primas de los managers (clasificacion.json).
"""
import datetime
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fantasy as F  # noqa: E402

AHORA = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
informe = [f"Importacion: {AHORA}"]


def log(t):
    print(t, flush=True)
    informe.append(t)


def primas(puntos, ing):
    """Primas por puesto en la jornada. Los empatados se reparten las primas de los puestos que ocupan."""
    n = len(puntos)
    por_puesto = [0.0] * n
    for i, v in enumerate(ing.get("primas_primeros", [])):
        if i < n:
            por_puesto[i] += v
    for i, v in enumerate(ing.get("primas_ultimos", [])):
        if i < n:
            por_puesto[n - 1 - i] += v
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
    nombres = {}
    for t in F.get(f"{F.API}/group/tournaments/{liga['grupo_fumbbl']}") or []:
        if isinstance(t, dict):
            nombres[t.get("id")] = t.get("name")
    calendario = defaultdict(lambda: [0, 0])   # ronda -> [jugados, total]
    nuevos = 0
    for tid in liga["temporada_2026_torneos"]:
        cal = F.get(f"{F.API}/tournament/schedule/{tid}") or []
        for m in cal:
            ronda = m.get("round")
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
            partidos[mid] = {"torneo": tid, "division": nombres.get(tid, str(tid)), "ronda": ronda,
                             "fecha": str(g.get("finished") or g.get("started") or "")[:16], "replay": rid,
                             "local": resumen["local"], "visitante": resumen["visitante"], "detalle": detalle}
            for pid, v in jug.items():
                if pid not in jugadores:
                    jugadores[pid] = dict(v, division=nombres.get(tid, str(tid)), estado="activo")
            for pid in resumen["muertos"]:
                if pid in jugadores:
                    jugadores[pid]["estado"] = "muerto"
                    jugadores[pid]["baja_en"] = mid
            nuevos += 1
            if nuevos % 10 == 0:
                print(f"  ... {nuevos} partidos nuevos", flush=True)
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


def clasificacion(R, partidos, jugadores, calendario):
    plantillas = F.cargar_json(os.path.join(F.DATOS, "plantillas.json"), {"managers": {}})
    activos = {m["nombre"] for m in (F.cargar_json(os.path.join(F.RAIZ, "config", "managers.json"), []) or [])}
    managers = {n: v for n, v in plantillas.get("managers", {}).items() if n in activos}
    ing = R["ingresos"]
    primera = R["liga_fumbowl"].get("primera_jornada_que_puntua", 1)
    a_mano = R["liga_fumbowl"].get("jornadas_cerradas_a_mano", [])
    # jornadas cerradas por el admin: {ronda: fecha de cierre}. Los partidos de esa ronda jugados
    # despues del cierre no puntuan (asi no cambian ingresos ni primas ya cobrados).
    cierres = {str(r): None for r in a_mano} if isinstance(a_mano, list) else {str(k): v for k, v in a_mano.items()}

    # puntos de cada jugador por jornada
    pj = defaultdict(lambda: defaultdict(float))
    for p in partidos.values():
        cierre = cierres.get(str(p["ronda"]))
        if cierre and str(p.get("fecha") or "") > cierre:
            continue
        for pid, det in p["detalle"].items():
            pj[pid][str(p["ronda"])] += F.puntos(det, R)
    puntos_jugadores = {pid: {r: round(v, 2) for r, v in d.items()} for pid, d in pj.items()}

    jornadas = []
    for r, c in calendario.items():
        if r == "None" or int(r) < primera:
            continue
        jornadas.append({"n": int(r), "jugados": c["jugados"], "total": c["total"],
                         "cerrada": c["jugados"] == c["total"] or str(r) in cierres})
    nombres = sorted(managers)
    tabla = {n: {"nombre": n, "equipo_fumbbl": managers[n].get("equipo_fumbbl"), "por_jornada": {}, "ingresos": {},
                 "saldo_inicial": managers[n].get("saldo_inicial", 0), "jornada_alta": managers[n].get("jornada_alta", primera)}
             for n in nombres}
    for j in jornadas:
        r = str(j["n"])
        pts = []
        for n in nombres:
            m = managers[n]
            if j["n"] < m.get("jornada_alta", primera):
                p = None
            else:
                p = round(sum(puntos_jugadores.get(pid, {}).get(r, 0) for pid in m["jugadores"]), 2)
            tabla[n]["por_jornada"][r] = p
            pts.append(p)
        if j["cerrada"]:
            jugaron = [i for i, p in enumerate(pts) if p is not None]
            pr = primas([pts[i] for i in jugaron], ing)
            for k, i in enumerate(jugaron):
                n = nombres[i]
                tabla[n]["ingresos"][r] = round(ing["fijo_por_jornada"] + ing["por_punto"] * max(pts[i], 0) + pr[k], 1)
    for n in nombres:
        t = tabla[n]
        t["total"] = round(sum(p for p in t["por_jornada"].values() if p is not None), 2)
        t["saldo"] = round(t["saldo_inicial"] + sum(t["ingresos"].values()), 1)
        t["valor_plantilla"] = round(sum(jugadores[pid]["coste"] for pid in managers[n]["jugadores"]
                                         if jugadores.get(pid, {}).get("estado") == "activo") / 1000)
        t["jugadores"] = managers[n]["jugadores"]
    orden = sorted(tabla.values(), key=lambda t: -t["total"])
    for i, t in enumerate(orden, 1):
        t["puesto"] = i
    return {"actualizado": AHORA, "liga": R["liga_fumbowl"].get("nombre", "Fumbowl"),
            "jornadas": jornadas, "managers": orden, "semilla": plantillas.get("semilla")}, puntos_jugadores


def main():
    R = F.reglas()
    partidos = F.cargar_json(os.path.join(F.DATOS, "partidos.json"), {})
    jugadores = F.cargar_json(os.path.join(F.DATOS, "jugadores.json"), {})
    if "--reprocesar" in sys.argv:
        # recalcula todos los partidos con el codigo actual (las repeticiones ya estan descargadas)
        partidos = {}
        for v in jugadores.values():
            if v.get("estado") == "muerto":
                v["estado"] = "activo"
                v.pop("baja_en", None)
        log("Reprocesando todos los partidos desde cero")
    ok = True
    try:
        calendario = importar_partidos(R, partidos, jugadores)
        if "--sin-despedidos" not in sys.argv:
            marcar_despedidos(jugadores)
    except Exception as e:  # noqa: BLE001
        ok = False
        log(f"FALLO al importar: {e}")
        calendario = {}
    F.guardar_json(os.path.join(F.DATOS, "partidos.json"), partidos)
    F.guardar_json(os.path.join(F.DATOS, "jugadores.json"), jugadores)
    if calendario:
        F.guardar_json(os.path.join(F.DATOS, "calendario.json"), calendario)
    cal = calendario or F.cargar_json(os.path.join(F.DATOS, "calendario.json"), {})
    clas, pts = clasificacion(R, partidos, jugadores, cal)
    F.guardar_json(os.path.join(F.DATOS, "clasificacion.json"), clas)
    F.guardar_json(os.path.join(F.DATOS, "puntos_jugadores.json"), pts)
    log(f"Jugadores: {len(jugadores)} | managers en la clasificacion: {len(clas['managers'])}")
    os.makedirs(os.path.join(F.RAIZ, "registro"), exist_ok=True)
    with open(os.path.join(F.RAIZ, "registro", "ultima_ejecucion.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(informe) + "\n")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
