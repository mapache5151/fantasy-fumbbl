"""Funciones comunes del FUMBBL Fantasy: descargas, lectura de repeticiones y puntuacion."""
import gzip
import json
import os
import re
import time
import urllib.error
import urllib.request
from collections import Counter

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATOS = os.path.join(RAIZ, "web", "datos")
CACHE = os.path.join(RAIZ, "cache_repeticiones")
API = "https://fumbbl.com/api"
UA = "FantasyFUMBBL/1.0 (importador diario, peticiones lentas)"
PAUSA = 0.5
COSTE_SUBIDA = 20000           # aproximacion: cada habilidad ganada suma 20k al precio
TIPOS_FICHABLES = {"Regular", "Big Guy"}
LESIONES_PERMANENTES = ("(-MA)", "(-ST)", "(-AG)", "(-PA)", "(-AV)")


def cargar_json(ruta, defecto=None):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, ValueError):
        return defecto


def guardar_json(ruta, datos):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    tmp = ruta + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, ruta)


def reglas():
    return cargar_json(os.path.join(RAIZ, "reglas_fantasy.json"))


def get(url, binario=False):
    time.sleep(PAUSA)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
    for intento in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                # limite total de 2 minutos aunque el servidor mande los datos con cuentagotas
                trozos, limite = [], time.time() + 120
                while True:
                    t = r.read(65536)
                    if not t:
                        break
                    trozos.append(t)
                    if time.time() > limite:
                        raise TimeoutError("descarga demasiado lenta")
            datos = b"".join(trozos)
            return datos if binario else json.loads(datos)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            print(f"  ! HTTP {e.code} en {url} (reintento {intento + 1})", flush=True)
            time.sleep(5 * (intento + 1))
        except Exception as e:  # noqa: BLE001
            print(f"  ! {type(e).__name__} en {url} (reintento {intento + 1})", flush=True)
            time.sleep(5 * (intento + 1))
    print(f"  ! no se pudo descargar {url}", flush=True)
    return None


def repeticion(rid):
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, f"{rid}.gz")
    if not os.path.exists(ruta):
        datos = get(f"{API}/replay/get/{rid}/gz", binario=True)
        if not datos or datos[:2] != b"\x1f\x8b":
            return None
        with open(ruta, "wb") as f:
            f.write(datos)
    with open(ruta, "rb") as f:
        return json.loads(gzip.decompress(f.read()))


def _reportes(rep):
    for cmd in (rep.get("gameLog") or {}).get("commandArray", []):
        rl = cmd.get("reportList") or {}
        for r in rl.get("reports", []) if isinstance(rl, dict) else []:
            yield r


# Star Players que se contratan en pareja: FUMBBL pone todo el coste en uno y 0 en el otro.
PAREJAS_STAR = [("Lucien Swift", "Valen Swift"), ("Grak", "Crumbleberry"), ("Dribl", "Drull")]


def _repartir_coste_parejas(jugadores):
    """Cada miembro de una pareja de Star Players vale la mitad del coste de la pareja."""
    por_equipo = {}
    for pid, j in jugadores.items():
        if j.get("tipo") == "Star":
            por_equipo.setdefault(j["equipo"], []).append(pid)
    for stars in por_equipo.values():
        gratis = [p for p in stars if not jugadores[p].get("coste")]
        for p in gratis:
            nombre = str(jugadores[p].get("nombre") or "")
            pareja = None
            for a, b in PAREJAS_STAR:
                otro = b if a.lower() in nombre.lower() else a if b.lower() in nombre.lower() else None
                if otro:
                    pareja = next((q for q in stars if otro.lower() in str(jugadores[q].get("nombre") or "").lower()), None)
                    break
            if pareja is None:   # pareja desconocida: la Star mas cara del mismo equipo
                caras = [q for q in stars if jugadores[q].get("coste")]
                pareja = max(caras, key=lambda q: jugadores[q]["coste"]) if caras else None
            if pareja and jugadores[pareja].get("coste"):
                mitad = jugadores[pareja]["coste"] / 2
                jugadores[p]["coste"] = jugadores[pareja]["coste"] = mitad


def _turnovers(rep, equipo_de, id_local):
    """Lista de jugadores que provocaron un turnover propio (uno por turno perdido).
    FUMBBL no marca los turnovers: se deduce del ultimo fallo del equipo que mueve antes de que acabe el turno.
    No cuenta: turnos que acaban en TD, expulsiones por falta (ya se cuentan aparte), rasgos negativos
    (Really Stupid, Bone Head...: en BB2020 no son turnover) ni lanzamientos de bombas."""
    juega_local = None
    cand, pase, entrega, baneo = None, None, None, False
    res = []
    for cmd in rep.get("gameLog", {}).get("commandArray", []):
        for r in (cmd.get("reportList") or {}).get("reports", []):
            rid = r.get("reportId")
            pid = r.get("playerId")
            mueve = lambda p: juega_local is not None and p in equipo_de and (equipo_de[p] == id_local) == juega_local
            if rid in ("dodgeRoll", "goForItRoll", "pickUpRoll", "jumpRoll", "leapRoll") and mueve(pid):
                cand = None if r.get("successful") else pid
            elif rid == "passRoll" and not r.get("bomb") and mueve(pid):
                if str(r.get("passResult")).upper() == "FUMBLE":
                    cand, pase = pid, None
                else:
                    pase = {"lanza": pid, "bueno": str(r.get("passResult")).upper() == "ACCURATE"}
                    cand = pid          # si nadie la atrapa, turnover del pasador
            elif rid == "throwTeamMateRoll" and mueve(pid):
                cand = pid if str(r.get("passResult")).upper() == "FUMBLE" else None
            elif rid == "handOver":
                entrega = r.get("catcherId")
            elif rid == "catchRoll" and not r.get("bomb"):
                if r.get("successful"):
                    cand = None if mueve(pid) else cand
                    if mueve(pid):
                        pase = entrega = None
                elif mueve(pid):
                    if pid == entrega:
                        cand = pid                      # entrega no atrapada: el receptor
                    elif pase:
                        cand = pid if pase["bueno"] else pase["lanza"]
            elif rid == "interceptionRoll" and r.get("successful") and pase and not r.get("bomb"):
                cand = pase["lanza"]
            elif rid == "injury" and r.get("skipInjuryParts") != "EVERYTHING_BUT_CAS":
                d = r.get("defenderId")
                a = r.get("attackerId")
                if mueve(d) and r.get("injuryType") in ("block", "dropDodge", "dropGfi", "dropLeap", "dropJump"):
                    # se excluye el Salvajismo Animal (un compañero le pega): no es caida propia
                    if r.get("injuryType") != "block" or not a or a == d or not mueve(a):
                        cand = d
            elif rid == "referee" and r.get("foulingPlayerBanned"):
                baneo = True
            elif rid == "turnEnd":
                if cand and not r.get("playerIdTouchdown") and not baneo:
                    res.append(cand)
                cand, pase, entrega, baneo = None, None, None, False
        for m in (cmd.get("modelChangeList") or {}).get("modelChangeArray", []):
            if m.get("modelChangeId") == "gameSetHomePlaying":
                juega_local = bool(m.get("modelChangeValue"))
    return res


def _icono(j, pp):
    """Icono de FUMBBL del jugador (tira de 4 columnas y una fila por variante)."""
    url = j.get("urlIconSet") or pp.get("urlIconSet") or ""
    m = re.search(r"(\d+)", str(url))
    if not m:
        return {}
    filas = max(1, int(pp.get("nrOfIcons") or 1))
    return {"icono": m.group(1), "icono_fila": min(max(0, int(j.get("positionIconIndex") or 0)), filas - 1), "icono_filas": filas}


def leer_partido(rep, R):
    """Devuelve (jugadores, detalle, resumen).
    jugadores: datos de cada jugador al empezar el partido.
    detalle: {pid: {accion: veces}} con las claves de reglas['puntos'].
    resumen: marcador, equipos y muertes del partido."""
    tipos = R["tipos_de_herida"]
    g = rep["game"]
    equipo_de, jugadores = {}, {}
    equipos = {}
    for lado, clave in (("local", "teamHome"), ("visitante", "teamAway")):
        eq = g[clave]
        equipos[lado] = {"id": eq["teamId"], "nombre": eq.get("teamName"), "raza": eq.get("race"),
                         "entrenador": eq.get("coach")}
        pos = {p.get("positionId"): p for p in eq.get("roster", {}).get("positionArray", [])}
        for j in eq.get("playerArray", []):
            pid = j["playerId"]
            equipo_de[pid] = eq["teamId"]
            pp = pos.get(j.get("positionId"), {})
            extra = len(set(j.get("skillArray") or []) - set(pp.get("skillArray") or []))
            jugadores[pid] = {"nombre": j.get("playerName"), "equipo": eq["teamId"], "equipo_nombre": eq.get("teamName"), "entrenador": eq.get("coach"),
                              "raza": eq.get("race"), "posicion": pp.get("positionName"), "tipo": j.get("playerType"),
                              "coste": (pp.get("cost") or 0) + extra * COSTE_SUBIDA, "subidas": extra,
                              "ma": j.get("movement"), "st": j.get("strength"), "ag": j.get("agility"),
                              "pa": j.get("passing"), "av": j.get("armour"),
                              "habilidades": list(j.get("skillArray") or []),
                              "lesiones": list(j.get("lastingInjuries") or []),
                              **_icono(j, pp)}
    _repartir_coste_parejas(jugadores)
    detalle = {}

    def suma(pid, clave, n=1):
        if n and pid in jugadores:
            detalle.setdefault(pid, Counter())[clave] += n

    gr = g.get("gameResult") or {}
    marcador = {}
    for lado, clave in (("local", "teamResultHome"), ("visitante", "teamResultAway")):
        tr = gr.get(clave) or {}
        marcador[lado] = tr.get("score", 0)
        for p in tr.get("playerResults", []):
            pid = p.get("playerId")
            if (p.get("turnsPlayed") or 0) > 0:
                suma(pid, "jugar_partido")
            suma(pid, "touchdown", p.get("touchdowns") or 0)
            suma(pid, "pase_completado", p.get("completions") or 0)
            suma(pid, "intercepcion", p.get("interceptions") or 0)
            suma(pid, "desvio", p.get("deflections") or 0)
            suma(pid, "mvp", p.get("playerAwards") or 0)
            if "secret" in str(p.get("sendToBoxReason") or "").lower():
                suma(pid, "expulsado_arma_secreta")
    ganador = None if marcador["local"] == marcador["visitante"] else ("local" if marcador["local"] > marcador["visitante"] else "visitante")
    for lado, clave in (("local", "teamResultHome"), ("visitante", "teamResultAway")):
        for p in (gr.get(clave) or {}).get("playerResults", []):
            if (p.get("turnsPlayed") or 0) > 0:
                if ganador == lado:
                    suma(p["playerId"], "victoria_equipo")
                elif ganador is None:
                    suma(p["playerId"], "empate_equipo")

    heridas, ultima_de = [], {}
    ultimo_faltero = None
    ultimo_actor = None          # jugador que esta haciendo la accion (para empujones al publico y bombas)
    tipo_forzado = {}            # defensor -> tipo real (p. ej. vomito que FUMBBL anota como "block")
    ultimo_placado = None        # objetivo del ultimo placaje (para "atacante derribado")
    for r in _reportes(rep):
        rid = r.get("reportId")
        if rid == "block":
            ultimo_placado = r.get("defenderId")
        if rid == "playerAction":
            ultimo_actor = r.get("actingPlayerId") or ultimo_actor
            tipo_forzado.clear()
            ultimo_placado = None
            if str(r.get("playerAction", "")).lower().startswith("foul"):
                ultimo_faltero = r.get("actingPlayerId")
        elif rid in ("projectileVomit", "stab", "chainsaw", "ballAndChain") and r.get("defenderId"):
            tipo_forzado[r["defenderId"]] = rid
            if r.get("playerId"):
                ultimo_actor = r.get("playerId")
        elif rid == "injury" and r.get("skipInjuryParts") != "EVERYTHING_BUT_CAS":
            d = r.get("defenderId")
            tipo = tipo_forzado.pop(d, None) or r.get("injuryType")
            atk = r.get("attackerId")
            if not atk and tipo in ("crowdpush", "bomb") and ultimo_actor != d:
                atk = ultimo_actor   # quien empujo al publico o lanzo la bomba
            if tipo == "block" and atk and equipo_de.get(atk) == equipo_de.get(d):
                # atacante derribado: FUMBBL anota a uno del propio equipo; la baja es del jugador placado
                atk = ultimo_placado if equipo_de.get(ultimo_placado) not in (None, equipo_de.get(d)) else None
            h = {"def": d, "atk": atk, "tipo": tipo, "estado": r.get("injury"), "si": r.get("seriousInjury"),
                 "regenerado": False}
            heridas.append(h)
            ultima_de[d] = h
        elif rid == "apothecaryChoice" and r.get("playerId") in ultima_de:
            h = ultima_de[r["playerId"]]
            h["estado"], h["si"] = r.get("playerState"), r.get("seriousInjury")
        elif ((rid == "regenerationRoll" and r.get("successful")) or
              (rid == "skillUse" and r.get("skill") == "Regeneration" and r.get("used"))) and r.get("playerId") in ultima_de:
            ultima_de[r["playerId"]]["regenerado"] = True
        elif rid == "referee" and r.get("foulingPlayerBanned") and ultimo_faltero:
            suma(ultimo_faltero, "expulsado_falta")
            suma(ultimo_faltero, "turnover_propio")

    # el resultado final de FUMBBL manda (apotecario, etc.): la ultima baja de cada jugador toma su lesion final
    final = {}
    for clave in ("teamResultHome", "teamResultAway"):
        for p in (gr.get(clave) or {}).get("playerResults", []):
            if p.get("seriousInjury"):
                final[p.get("playerId")] = str(p["seriousInjury"])
    for d, h in ultima_de.items():
        if d in final and (h["estado"] or 0) >= 6 and not h["regenerado"]:
            h["estado"], h["si"] = (8, final[d]) if "dead" in final[d].lower() else (7, final[d])

    for pid in _turnovers(rep, equipo_de, g["teamHome"]["teamId"]):
        suma(pid, "turnover_propio")

    muertos = []
    for h in heridas:
        est = h["estado"] or 0
        if est < 5:
            continue
        tipo = h["tipo"]
        cat = ("placaje" if tipo in tipos["placaje"] else "falta" if tipo in tipos["falta"]
               else None if tipo in tipos["caida_propia_sin_atacante"] else "otros_medios")
        grave = est == 7 and any(x in str(h["si"]) for x in LESIONES_PERMANENTES)
        if h["regenerado"]:
            # se regenero: la victima no sufre nada; el atacante cuenta la baja pero sin extras
            grave = False
        elif est in (6, 7):
            suma(h["def"], "sufrir_lesion_grave" if grave else "sufrir_lesion")
        elif est == 8:
            suma(h["def"], "morir")
            muertos.append(h["def"])
        atk = h["atk"]
        if not atk or not cat or equipo_de.get(atk) == equipo_de.get(h["def"]):
            continue
        if est == 5:
            if cat in ("placaje", "falta"):
                suma(atk, f"ko_causado_{cat}")
            continue
        suma(atk, {"placaje": "baja_causada_placaje", "falta": "baja_causada_falta"}.get(cat, "baja_causada_otros_medios"))
        if grave:
            suma(atk, "extra_lesion_grave_causada")
        if est == 8 and not h["regenerado"]:
            suma(atk, "extra_muerte_causada")
            suma(atk, "extra_muerte_por_subida_del_muerto", jugadores.get(h["def"], {}).get("subidas", 0))
            victima = jugadores.get(h["def"], {})
            if victima.get("tipo") == "Star":
                suma(atk, "extra_muerte_star_player_por_cada_50k", int((victima.get("coste") or 0) // 50000))
    # se pierden el proximo partido: lesion seria (Seriously Hurt, Serious Injury o lesion permanente), no muertos
    mng = []
    for clave in ("teamResultHome", "teamResultAway"):
        for p in (gr.get(clave) or {}).get("playerResults", []):
            si = str(p.get("seriousInjury") or "")
            if si and "dead" not in si.lower() and p.get("playerId") not in muertos:
                mng.append(p.get("playerId"))
    resumen = {"local": dict(equipos["local"], marcador=marcador["local"]),
               "visitante": dict(equipos["visitante"], marcador=marcador["visitante"]),
               "muertos": muertos, "pierden_proximo": mng}
    return jugadores, {pid: dict(c) for pid, c in detalle.items()}, resumen


def puntos(detalle, R):
    """Puntos de un jugador a partir de su detalle y la tabla de puntos actual."""
    P = R["puntos"]
    total = 0.0
    for clave, n in (detalle or {}).items():
        v = P.get(clave)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            total += v * n
    return round(total, 2)
