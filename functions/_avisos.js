// Avisos dentro de la web (campanita) y notificaciones al movil (Firebase Cloud Messaging).
import { db, ahoraIso, tokenServicio } from "./_lib.js";

const PROYECTO = "fantasy-fumbbl";
const WEB = "https://fantasy-fumbbl.pages.dev";

// Añade a "ops" el aviso para uid y deja apuntada la notificacion al movil (se envia al terminar la peticion)
export function avisar(context, ops, uid, liga, texto, tipo = "aviso") {
  if (!uid) return;
  ops.push({ poner: `usuarios/${uid}/avisos/${db.nuevoId()}`, datos: { texto, liga, tipo, fecha: ahoraIso(), leido: false } });
  ops.push({ incrementar: `usuarios/${uid}`, campo: "avisos_nuevos", n: 1 });
  (context._push = context._push || []).push({ uid, liga, texto });
}

// Envia las notificaciones apuntadas (no debe romper nunca la peticion)
export async function enviarPendientes(context) {
  const lista = context._push || [];
  context._push = [];
  if (!lista.length) return;
  try {
    const acceso = await tokenServicio(context.env);
    const usuarios = {};
    for (const p of lista) {
      if (!(p.uid in usuarios)) usuarios[p.uid] = await db.leer(context.env, `usuarios/${p.uid}`).catch(() => null);
      const tokens = ((usuarios[p.uid] || {}).tokens || []).slice(-5);
      for (const token of tokens) {
        await fetch(`https://fcm.googleapis.com/v1/projects/${PROYECTO}/messages:send`, {
          method: "POST", headers: { authorization: `Bearer ${acceso}`, "content-type": "application/json" },
          body: JSON.stringify({ message: { token, webpush: { notification: { title: "FUMBBL Fantasy", body: p.texto, icon: `${WEB}/icono-192.png` },
            fcm_options: { link: `${WEB}/?l=${encodeURIComponent(p.liga || "")}` } } } }),
        }).catch(() => null);
      }
    }
  } catch (e) { /* sin notificaciones si algo falla */ }
}

export async function verAvisos(env, uid) {
  const avisos = await db.consulta(env, `usuarios/${uid}`, "avisos", { orden: ["fecha", "DESCENDING"], limite: 30 });
  return { avisos };
}
export async function avisosLeidos(env, uid) {
  await db.lote(env, [{ cambiar: `usuarios/${uid}`, datos: { avisos_nuevos: 0 } }]);
  return { ok: true };
}
// Borra un aviso (id) o todos los del usuario (todos: true)
export async function borrarAvisos(env, uid, b) {
  if (b.todos) {
    const todos = await db.lista(env, `usuarios/${uid}/avisos`);
    for (let i = 0; i < todos.length; i += 400)
      await db.lote(env, todos.slice(i, i + 400).map((x) => ({ borrar: `usuarios/${uid}/avisos/${x._id}` })));
    await db.lote(env, [{ cambiar: `usuarios/${uid}`, datos: { avisos_nuevos: 0 } }]);
    return { ok: true, borrados: todos.length };
  }
  const id = String(b.id || "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return { ok: false };
  await db.lote(env, [{ borrar: `usuarios/${uid}/avisos/${id}` }]);
  return { ok: true, borrados: 1 };
}
export async function guardarToken(env, uid, token, quitar = false) {
  token = String(token || "");
  if (token.length < 20 || token.length > 400) return { ok: false };
  const u = await db.leer(env, `usuarios/${uid}`);
  if (!u) return { ok: false };
  const tokens = quitar ? (u.tokens || []).filter((t) => t !== token) : [...new Set([...(u.tokens || []), token])].slice(-5);
  await db.lote(env, [{ cambiar: `usuarios/${uid}`, datos: { tokens } }]);
  return { ok: true };
}
