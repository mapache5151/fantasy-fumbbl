"""Compara los 156 (o los que haya) partidos importados con los datos oficiales de FUMBBL.
Por equipo y partido comprueba: touchdowns vs marcador, y bajas causadas vs las que cuenta FUMBBL.
Escribe resultado_comprobacion.txt en la carpeta del proyecto (la de los .bat)."""
import os, sys, json, time
from collections import Counter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fantasy as F

CACHE_M = os.path.join(F.RAIZ, "cache_partidos")


def match(mid):
    os.makedirs(CACHE_M, exist_ok=True)
    ruta = os.path.join(CACHE_M, f"{mid}.json")
    if os.path.exists(ruta):
        return F.cargar_json(ruta, None)
    m = F.get(f"{F.API}/match/get/{mid}")
    if isinstance(m, dict):
        F.guardar_json(ruta, m)
    return m


def main():
    if os.path.isdir(os.path.join(F.RAIZ, "web", "datos", "fumbowl")):
        F.DATOS = os.path.join(F.RAIZ, "web", "datos", sys.argv[1] if len(sys.argv) > 1 else "fumbowl")
    partidos = F.cargar_json(os.path.join(F.DATOS, "partidos.json"), {})
    jugadores = F.cargar_json(os.path.join(F.DATOS, "jugadores.json"), {})
    lineas, mal_td, dif_bajas, total = [], 0, 0, 0
    stats = Counter()
    for i, (mid, p) in enumerate(sorted(partidos.items())):
        m = match(mid)
        if not isinstance(m, dict):
            lineas.append(f"{mid}: no se pudo descargar de FUMBBL")
            continue
        total += 1
        nuestro = {}
        for lado in ("local", "visitante"):
            nuestro[str(p[lado]["id"])] = Counter()
        for pid, det in p["detalle"].items():
            eq = str(jugadores.get(pid, {}).get("equipo"))
            if eq in nuestro:
                nuestro[eq].update(det)
        for t in (m.get("team1") or {}, m.get("team2") or {}):
            eq = str(t.get("id"))
            n = nuestro.get(eq)
            if n is None:
                lineas.append(f"{mid}: equipo {eq} no encontrado en nuestros datos")
                continue
            cas = t.get("casualties") or {}
            fb = (cas.get("bh") or 0) + (cas.get("si") or 0) + (cas.get("rip") or 0)
            nb = n["baja_causada_placaje"] + n["baja_causada_otros_medios"]
            td_ok = n["touchdown"] == (t.get("score") or 0)
            stats["turnovers"] += n["turnover_propio"]
            stats["equipos"] += 1
            stats["muertes_fumbbl"] += cas.get("rip") or 0
            stats["muertes_nuestras"] += n["extra_muerte_causada"]
            if not td_ok:
                mal_td += 1
                lineas.append(f"{mid} {t.get('name')}: TD nuestros {n['touchdown']} vs marcador {t.get('score')}")
            if nb != fb:
                dif_bajas += 1
                lineas.append(f"{mid} {t.get('name')}: bajas (placaje+otros) nuestras {nb} vs FUMBBL {fb} "
                              f"[bh {cas.get('bh')}, si {cas.get('si')}, rip {cas.get('rip')}] | "
                              f"nuestras: placaje {n['baja_causada_placaje']}, otros {n['baja_causada_otros_medios']}, "
                              f"falta {n['baja_causada_falta']}, muertes {n['extra_muerte_causada']}")
        if (i + 1) % 20 == 0:
            print(f"  ... {i + 1} partidos comprobados", flush=True)
    cab = [f"Partidos comprobados: {total}",
           f"Equipos con TD distintos al marcador: {mal_td}",
           f"Equipos con bajas distintas a FUMBBL: {dif_bajas} (puede ser normal: FUMBBL no cuenta faltas ni empujones al publico)",
           f"Muertes causadas: nuestras {stats['muertes_nuestras']} vs FUMBBL {stats['muertes_fumbbl']}",
           f"Turnovers por equipo y partido (media): {stats['turnovers'] / max(1, stats['equipos']):.1f}",
           "", "DIFERENCIAS:"]
    ruta = os.path.join(os.path.dirname(F.RAIZ), "resultado_comprobacion.txt")
    with open(ruta, "w", encoding="utf-8") as f:
        f.write("\n".join(cab + lineas) + "\n")
    print("\n".join(cab[:5]))
    print(f"Detalle en {ruta}")


if __name__ == "__main__":
    main()
