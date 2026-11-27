"""Da por terminada una jornada (para partidos suspendidos que no se juegan).
Uso: python importador/cerrar_jornada.py 4          -> cierra la jornada 4 ahora
     python importador/cerrar_jornada.py 4 --abrir  -> la vuelve a abrir"""
import json, os, sys, datetime
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ruta = os.path.join(RAIZ, "reglas_fantasy.json")
with open(ruta, encoding="utf-8") as f:
    R = json.load(f)
liga = R["liga_fumbowl"]
c = liga.get("jornadas_cerradas_a_mano", [])
if isinstance(c, list):
    c = {str(r): None for r in c}
n = sys.argv[1].strip()
if not n.isdigit():
    sys.exit("El numero de jornada no es valido")
if "--abrir" in sys.argv:
    c.pop(n, None)
    print(f"Jornada {n} abierta otra vez.")
else:
    # misma hora que usan las fechas de los partidos de FUMBBL (hora de Europa central)
    ahora = datetime.datetime.now().strftime("%Y-%m-%dT%H:%M")
    c[n] = ahora
    print(f"Jornada {n} cerrada a fecha {ahora}. Los partidos de esa jornada que se jueguen despues no puntuaran.")
liga["jornadas_cerradas_a_mano"] = c
with open(ruta, "w", encoding="utf-8") as f:
    json.dump(R, f, ensure_ascii=False, indent=2)
