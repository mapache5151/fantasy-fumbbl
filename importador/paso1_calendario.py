# Paso 1 del FUMBBL Fantasy: comprobar el calendario de una liga en la API de FUMBBL.
# Uso: python paso1_calendario.py <codigo_del_grupo>
# Escribe el resumen en resultado_paso1.txt (misma carpeta).
import gzip
import json
import os
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict

API = "https://fumbbl.com/api"
UA = "FantasyFUMBBL-paso1/0.1 (prueba lenta y educada)"
PAUSA = 0.6
salida = []


def log(*a):
    t = " ".join(str(x) for x in a)
    print(t)
    salida.append(t)


def get(url, binario=False):
    time.sleep(PAUSA)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            datos = r.read()
    except urllib.error.HTTPError as e:
        log(f"  ! HTTP {e.code} en {url}")
        return None
    except Exception as e:  # noqa: BLE001
        log(f"  ! error de red en {url}: {e}")
        return None
    if binario:
        return datos
    try:
        return json.loads(datos)
    except ValueError:
        log(f"  ! respuesta no JSON en {url}: {datos[:200]!r}")
        return None


def main():
    gid = sys.argv[1] if len(sys.argv) > 1 else input("Codigo del grupo de la liga: ").strip()
    log(f"=== Paso 1 - grupo {gid} - {time.strftime('%Y-%m-%d %H:%M')} ===\n")

    torneos = get(f"{API}/group/tournaments/{gid}")
    if not torneos:
        log("No se han podido leer los torneos del grupo. Revisa el codigo.")
        return
    if isinstance(torneos, dict):
        torneos = torneos.get("tournaments") or list(torneos.values())
    log(f"1) Torneos del grupo: {len(torneos)}")
    log(f"   Campos de cada torneo: {sorted(torneos[0].keys()) if torneos and isinstance(torneos[0], dict) else '?'}")
    for t in torneos[-15:]:
        if isinstance(t, dict):
            log("   - " + json.dumps({k: t.get(k) for k in ("id", "name", "type", "status", "season", "start", "end") if k in t}, ensure_ascii=False))

    ultimos = [t for t in torneos if isinstance(t, dict) and t.get("id")][-3:]
    for t in reversed(ultimos):
        tid = t["id"]
        log(f"\n2) Calendario del torneo {tid} ({t.get('name')})")
        cal = get(f"{API}/tournament/schedule/{tid}")
        if not cal:
            log("   Sin calendario.")
            continue
        log(f"   Partidos en el calendario: {len(cal)}")
        log(f"   Campos de un partido: {sorted(cal[0].keys())}")
        por_ronda = defaultdict(lambda: [0, 0])
        equipos = set()
        jugados = []
        sin_ronda = 0
        for m in cal:
            r = m.get("round")
            if r is None:
                sin_ronda += 1
            res = m.get("result") or {}
            hecho = bool(res.get("id"))
            por_ronda[r][0] += 1
            por_ronda[r][1] += int(hecho)
            for e in m.get("teams") or []:
                equipos.add(e.get("id"))
            if hecho:
                jugados.append(m)
        log(f"   Equipos distintos: {len(equipos)}  |  Partidos sin ronda: {sin_ronda}")
        log("   Ronda: jugados / total")
        for r in sorted(por_ronda, key=lambda x: (x is None, x)):
            tot, hechos = por_ronda[r]
            log(f"     {r}: {hechos}/{tot}")

        if not jugados:
            log("   Aun no hay partidos jugados en este torneo.")
            continue

        log("\n3) Partidos jugados: fecha real vs ronda (muestra de 12)")
        muestra = jugados[:: max(1, len(jugados) // 12)][:12]
        fechas_por_ronda = defaultdict(list)
        for m in muestra:
            mid = m["result"]["id"]
            p = get(f"{API}/match/get/{mid}")
            if p:
                fechas_por_ronda[m.get("round")].append(p.get("date"))
                log(f"   ronda {m.get('round')}  partido {mid}  fecha {p.get('date')} {p.get('time')}  "
                    f"replay {m['result'].get('replayId') or p.get('replayId')}  concedido {p.get('conceded')}")
        log("   Rango de fechas por ronda (si se solapan, hay partidos adelantados/atrasados):")
        for r in sorted(fechas_por_ronda, key=lambda x: (x is None, x)):
            fs = sorted(f for f in fechas_por_ronda[r] if f)
            if fs:
                log(f"     ronda {r}: {fs[0]} -> {fs[-1]}")

        log("\n4) Repeticion descargable")
        m = jugados[-1]
        rid = m["result"].get("replayId")
        if not rid:
            p = get(f"{API}/match/get/{m['result']['id']}")
            rid = p and p.get("replayId")
        datos = get(f"{API}/replay/get/{rid}/gz", binario=True) if rid else None
        if datos and datos[:2] == b"\x1f\x8b":
            rep = json.loads(gzip.decompress(datos))
            reglas = next((o.get("gameOptionValue") for o in (rep.get("game", {}).get("gameOptions") or {}).get("gameOptionArray", [])
                           if o.get("gameOptionId") == "rulesVersion"), "?")
            heridas = Counter()
            for cmd in (rep.get("gameLog") or {}).get("commandArray", []):
                rl = cmd.get("reportList") or {}
                for rp in rl.get("reports", []) if isinstance(rl, dict) else []:
                    if rp.get("reportId") == "injury" and rp.get("skipInjuryParts") != "EVERYTHING_BUT_CAS":
                        heridas[rp.get("injuryType")] += 1
            log(f"   OK: repeticion {rid}, {len(datos) // 1024} KB, reglas {reglas}")
            log(f"   Tiradas de herida por tipo: {dict(heridas)}")
        else:
            log(f"   FALLO: no se pudo descargar la repeticion {rid}")
        break  # con el torneo mas reciente que tenga partidos jugados es suficiente

    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "resultado_paso1.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(salida))
    log("\nGuardado en resultado_paso1.txt")


if __name__ == "__main__":
    main()
