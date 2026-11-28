// Service worker: hace la web instalable y recibe las notificaciones al movil (Firebase Cloud Messaging).
importScripts("https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js");
firebase.initializeApp({
  apiKey: "AIzaSyCkWWF1x-8dJSeu01P4mPcc9ISt6YnDdkM",
  authDomain: "fantasy-fumbbl.firebaseapp.com",
  projectId: "fantasy-fumbbl",
  messagingSenderId: "613206493240",
  appId: "1:613206493240:web:76764445bf3ec3f5ea3ecd",
});
firebase.messaging();   // muestra sola la notificacion cuando la web esta cerrada
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});   // necesario para que se pueda instalar; no guarda nada en cache
