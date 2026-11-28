// Campanita de avisos, notificaciones al movil y boton para instalar la web como app.
import { C, $, esc, fecha, aviso, api } from "./cuenta.js";

const VAPID = "BOw_JvDicm0EGMht63y9hETGAOH6dW50ETkhLQsoqvp8PnJ8uxj8ghjw2MrZmZGFeqGBSFB242X6juVeSIgpFwQ";
const A = { instalar: null };

// ---------- service worker (app instalable + notificaciones) ----------
let registro = null;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then((r) => { registro = r; }).catch(() => {});

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); A.instalar = e; pintarBotones(); });
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalada = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;

function pintarBotones() {
  const c = $("#cuenta");
  if (!c) return;
  let caja = $("#botonesApp");
  if (!caja) { caja = document.createElement("span"); caja.id = "botonesApp"; caja.style.cssText = "display:flex;gap:8px;align-items:center"; c.prepend(caja); }
  const nuevos = (C.yo && C.yo.avisos_nuevos) || 0;
  caja.innerHTML = `${!instalada() && (A.instalar || esIOS) ? `<button class="btn sec" id="instalarApp" title="Instalar la web como una app">📲 Instalar</button>` : ""}
    ${C.user ? `<button class="btn sec" id="campana" title="Avisos" style="position:relative">🔔${nuevos ? `<span style="position:absolute;top:-6px;right:-6px;background:var(--rojo);color:#fff;border-radius:10px;font-size:11px;padding:0 6px">${nuevos}</span>` : ""}</button>` : ""}`;
  const ia = $("#instalarApp");
  if (ia) ia.onclick = async () => {
    if (A.instalar) { A.instalar.prompt(); await A.instalar.userChoice; A.instalar = null; pintarBotones(); }
    else modal(`<h3>Instalar en iPhone o iPad</h3><p>1. Abre esta web en <b>Safari</b>.</p><p>2. Pulsa el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba).</p>
      <p>3. Elige <b>Añadir a pantalla de inicio</b>.</p><p class="sub">Las notificaciones en iPhone solo funcionan con la app instalada así (iOS 16.4 o posterior).</p>`);
  };
  const cp = $("#campana");
  if (cp) cp.onclick = abrirAvisos;
}

function modal(html) {
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="caja" style="max-width:520px;max-height:80vh;overflow-y:auto">${html}<div class="fila"><button class="btn sec" data-cerrar>Cerrar</button></div></div>`;
  m.onclick = (e) => { if (e.target === m || e.target.dataset.cerrar !== undefined) m.remove(); };
  document.body.appendChild(m);
  return m;
}

async function abrirAvisos() {
  const m = modal(`<div class="fila" style="justify-content:space-between"><h3 style="margin:0">Avisos</h3><button class="btn sec" id="borrarTodos" style="display:none">🗑 Borrar todos</button></div>
    <div id="listaAvisos"><p class="sub">Cargando…</p></div><div id="cajaPush" class="fila"></div>`);
  const lista = m.querySelector("#listaAvisos"), bTodos = m.querySelector("#borrarTodos");
  const vacio = () => { lista.innerHTML = `<p class="sub">No tienes avisos.</p>`; bTodos.style.display = "none"; };
  try {
    const r = await api("avisos");
    if (!r.avisos.length) vacio();
    else {
      bTodos.style.display = "";
      lista.innerHTML = r.avisos.map((a) => `<div data-aviso="${esc(a._id)}" style="display:flex;gap:8px;align-items:flex-start;border-bottom:1px solid var(--linea);padding:6px 0;${a.leido ? "" : "font-weight:600"}">
        <div style="flex:1">${esc(a.texto)}<div class="sub">${fecha(a.fecha)}${a.liga ? " · " + esc(a.liga) : ""}</div></div>
        <button class="btn sec" data-borrar="${esc(a._id)}" title="Borrar este aviso" style="padding:2px 9px">✕</button></div>`).join("");
      lista.querySelectorAll("[data-borrar]").forEach((b) => (b.onclick = async () => {
        b.disabled = true;
        try { await api("avisos_borrar", { id: b.dataset.borrar }); b.closest("[data-aviso]").remove(); if (!lista.querySelector("[data-aviso]")) vacio(); }
        catch (e) { b.disabled = false; aviso(e.message); }
      }));
      bTodos.onclick = async () => {
        if (!confirm("¿Borrar todos tus avisos? No se pueden recuperar.")) return;
        bTodos.disabled = true;
        try { await api("avisos_borrar", { todos: true }); vacio(); C.yo && (C.yo.avisos_nuevos = 0); pintarBotones(); }
        catch (e) { aviso(e.message); } finally { bTodos.disabled = false; }
      };
    }
    if (C.yo && C.yo.avisos_nuevos) { await api("avisos_leidos", {}); C.yo.avisos_nuevos = 0; pintarBotones(); }
  } catch (e) { lista.innerHTML = `<p class="sub">${esc(e.message)}</p>`; }
  const cp = m.querySelector("#cajaPush");
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    cp.innerHTML = `<span class="sub">${esIOS && !instalada() ? "Para recibir notificaciones en el móvil, instala primero la app (botón 📲 Instalar)." : "Este navegador no permite notificaciones."}</span>`;
  } else if (Notification.permission === "denied") {
    cp.innerHTML = `<span class="sub">Has bloqueado las notificaciones. Puedes permitirlas en los ajustes del navegador o del móvil.</span>`;
  } else pintarPush(cp);
}

const pushActivo = () => { try { return localStorage.getItem("push") === "si"; } catch (e) { return false; } };
const marcarPush = (si) => { try { localStorage.setItem("push", si ? "si" : "no"); } catch (e) { /* nada */ } };

function pintarPush(cp) {
  if (Notification.permission === "granted" && pushActivo()) {
    cp.innerHTML = `<span class="sub">✅ Notificaciones activadas en este dispositivo.</span> <button class="btn sec" id="quitarPush">Desactivar notificaciones</button>`;
    cp.querySelector("#quitarPush").onclick = async () => { if (await desactivarPush()) pintarPush(cp); };
    activarPush(false);   // renueva el token por si ha cambiado
  } else {
    cp.innerHTML = `<button class="btn" id="activarPush">Recibir notificaciones en este dispositivo</button>`;
    cp.querySelector("#activarPush").onclick = async () => { if (await activarPush(true)) pintarPush(cp); };
  }
}

async function mensajeria() {
  const reg = registro || (await navigator.serviceWorker.ready);
  const { getApp } = await import("https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js");
  const fm = await import("https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging.js");
  return { reg, fm, m: fm.getMessaging(getApp()) };
}

async function desactivarPush() {
  try {
    const { reg, fm, m } = await mensajeria();
    const token = await fm.getToken(m, { vapidKey: VAPID, serviceWorkerRegistration: reg }).catch(() => null);
    if (token) await api("push", { token, quitar: true });
    await fm.deleteToken(m).catch(() => {});
    marcarPush(false);
    aviso("Notificaciones desactivadas en este dispositivo");
    return true;
  } catch (e) { aviso("No se pudieron desactivar las notificaciones: " + (e.message || e)); return false; }
}

async function activarPush(pedir) {
  try {
    if (pedir && (await Notification.requestPermission()) !== "granted") { aviso("Sin permiso no se pueden enviar notificaciones"); return false; }
    const { reg, fm, m } = await mensajeria();
    const token = await fm.getToken(m, { vapidKey: VAPID, serviceWorkerRegistration: reg });
    if (token) { await api("push", { token }); marcarPush(true); }
    return !!token;
  } catch (e) { if (pedir) aviso("No se pudieron activar las notificaciones: " + (e.message || e)); return false; }
}

// se repinta cuando cambia la cabecera (entrar, salir, avisos nuevos)
window.trasCabecera = pintarBotones;
setTimeout(pintarBotones, 500);
