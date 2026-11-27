# Paso 2 del FUMBBL Fantasy: comprueba desde GitHub Actions que se llega a FUMBBL y a Firebase.
import datetime
import json
import os
import sys
import urllib.request

API = "https://fumbbl.com/api"
UA = "FantasyFUMBBL/0.2 (importador, 1 vez al dia)"
TORNEO_PRUEBA = 67679  # 1a Div. Fumbowl 2026
ahora = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
informe = [f"Ejecucion: {ahora}"]
ok = True


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status, json.loads(r.read())


# 1) FUMBBL
try:
    st, partidos = get(f"{API}/match/list")
    st2, cal = get(f"{API}/tournament/schedule/{TORNEO_PRUEBA}")
    jugados = sum(1 for m in cal if (m.get("result") or {}).get("id"))
    informe.append(f"FUMBBL OK: lista de partidos HTTP {st} ({len(partidos)}), calendario 1a Div HTTP {st2} ({jugados}/{len(cal)} jugados)")
except Exception as e:  # noqa: BLE001
    ok = False
    informe.append(f"FUMBBL FALLO: {e}")

# 2) Firebase
clave = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip()
if not clave:
    ok = False
    informe.append("FIREBASE FALLO: falta el secreto FIREBASE_SERVICE_ACCOUNT en GitHub")
else:
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore
        firebase_admin.initialize_app(credentials.Certificate(json.loads(clave)))
        db = firestore.client()
        db.collection("estado").document("importador").set({
            "ultimaEjecucion": ahora,
            "fumbblOk": ok,
            "mensaje": "Paso 2: conexion comprobada",
        })
        informe.append("FIREBASE OK: escrito estado/importador")
    except Exception as e:  # noqa: BLE001
        ok = False
        informe.append(f"FIREBASE FALLO: {e}")

texto = "\n".join(informe)
print(texto)
os.makedirs("registro", exist_ok=True)
with open("registro/ultima_ejecucion.txt", "w", encoding="utf-8") as f:
    f.write(texto + "\n")
sys.exit(0 if ok else 1)
