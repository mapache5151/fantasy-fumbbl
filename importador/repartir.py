"""Reparto aleatorio de 11 jugadores a cada manager de config/managers.json que aun no tenga plantilla.
- Reparto inicial (nadie tiene plantilla): presupuesto inicial de reglas_fantasy.json.
- Manager nuevo a mitad de temporada: presupuesto = el menor (saldo + valor de plantilla) de los managers actuales.
Reglas: sin pasar del presupuesto, maximo N del mismo equipo, ninguno del propio equipo, solo jugadores libres.
La semilla es publica: con la misma semilla y los mismos datos el reparto sale identico.
Uso: python repartir.py --semilla "texto"
"""
import argparse
import datetime
import os
import random
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fantasy as F  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--semilla", required=True)
    a = ap.parse_args()
    R = F.reglas()
    pl = R["plantilla"]
    jugadores = F.cargar_json(os.path.join(F.DATOS, "jugadores.json"), {})
    ruta_pl = os.path.join(F.DATOS, "plantillas.json")
    plantillas = F.cargar_json(ruta_pl, {"managers": {}})
    config = F.cargar_json(os.path.join(F.RAIZ, "config", "managers.json"), []) or []
    activos = {m["nombre"] for m in config}
    actuales = {n: v for n, v in plantillas["managers"].items() if n in activos}
    nuevos = [m for m in config if m["nombre"] not in actuales]
    if not nuevos:
        print("No hay managers nuevos: nadie a quien repartir.")
        return
    if not jugadores:
        sys.exit("No hay jugadores importados todavia: ejecuta primero el importador.")

    clas = F.cargar_json(os.path.join(F.DATOS, "clasificacion.json"), {}) or {}
    calendario = F.cargar_json(os.path.join(F.DATOS, "calendario.json"), {}) or {}
    if actuales:
        riqueza = {t["nombre"]: t.get("saldo", 0) + t.get("valor_plantilla", 0) for t in clas.get("managers", [])}
        presupuesto = int(min(riqueza.values()) * 1000) if riqueza else pl["presupuesto_inicial"] * 1000
        cerradas = [int(r) for r, c in calendario.items() if r != "None" and c["jugados"] == c["total"]]
        jornada_alta = max(cerradas) + 1 if cerradas else R["liga_fumbowl"].get("primera_jornada_que_puntua", 1)
    else:
        presupuesto = pl["presupuesto_inicial"] * 1000
        jornada_alta = R["liga_fumbowl"].get("primera_jornada_que_puntua", 1)

    ocupados = {pid for v in actuales.values() for pid in v["jugadores"]}
    libres = [dict(v, id=pid) for pid, v in jugadores.items()
              if pid not in ocupados and v.get("estado") == "activo" and v.get("tipo") in F.TIPOS_FICHABLES]
    rng = random.Random(a.semilla)
    rng.shuffle(nuevos)
    print(f"Semilla: {a.semilla} | presupuesto: {presupuesto // 1000}k | libres: {len(libres)} | managers a repartir: {len(nuevos)}")
    for m in nuevos:
        propios = str(m.get("equipo_fumbbl") or "")
        candidatos = [j for j in libres if str(j["equipo"]) != propios]
        for _ in range(20000):
            muestra = rng.sample(candidatos, pl["jugadores_reparto_inicial"])
            coste = sum(j["coste"] for j in muestra)
            if coste <= presupuesto and max(Counter(j["equipo"] for j in muestra).values()) <= pl["maximo_mismo_equipo"]:
                break
        else:
            sys.exit(f"No se encontro un reparto valido para {m['nombre']}")
        ids = [j["id"] for j in muestra]
        plantillas["managers"][m["nombre"]] = {
            "equipo_fumbbl": m.get("equipo_fumbbl"), "jugadores": ids, "coste": coste // 1000,
            "saldo_inicial": (presupuesto - coste) // 1000, "jornada_alta": jornada_alta,
            "alta": datetime.date.today().isoformat(), "semilla": a.semilla}
        usados = set(ids)
        libres = [j for j in libres if j["id"] not in usados]
        print(f"  {m['nombre']}: {coste // 1000}k, saldo {(presupuesto - coste) // 1000}k")
    if not plantillas.get("semilla"):
        plantillas["semilla"] = a.semilla
    F.guardar_json(ruta_pl, plantillas)
    print("Plantillas guardadas.")


if __name__ == "__main__":
    main()
