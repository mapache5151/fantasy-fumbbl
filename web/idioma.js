// Idioma de la web: español (original) o inglés. En inglés se traduce el texto ya pintado con un diccionario
// (EXACTO: el texto completo de un elemento; FRASES: trozos dentro de un texto, de mas largo a mas corto).
(function () {
  let idioma = "es";
  try { idioma = localStorage.getItem("idioma") || ((navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en"); } catch (e) { /* nada */ }
  window.IDIOMA = idioma;

  const EXACTO = {
    "Ligas": "Leagues", "Clasificación": "Standings", "Jornadas": "Rounds", "Plantillas": "Squads", "Jugadores": "Players",
    "Mi equipo": "My team", "Mercado": "Market", "Chat": "Chat", "Mi liga": "My league", "Historial": "Log", "Admin": "Admin",
    "Contacto": "Contact", "Salir": "Log out", "Entrar": "Enter", "Entrar con Google": "Sign in with Google",
    "Jugador": "Player", "Equipo": "Team", "Entrenador": "Coach", "Puntos": "Points", "Media": "Avg", "Precio": "Price", "Dueño": "Owner",
    "Manager": "Manager", "Saldo": "Balance", "Plantilla": "Squad", "Total": "Total", "Fecha": "Date", "Quién": "Who", "Qué": "What",
    "Guardar": "Save", "Cerrar": "Close", "Enviar": "Send", "Pujar": "Bid", "Blindar": "Shield", "Añadir": "Add", "Actualizar": "Refresh",
    "Ahora no": "Not now", "Elegir nick": "Choose nick", "Elige tu nick": "Choose your nick", "Pedir unirme": "Request to join",
    "Vas ganando": "You're winning", "libre": "free", "no fichable": "not signable", "terminada": "finished", "Reabrir": "Reopen",
    "Dar por terminada": "Mark as finished", "Rechazar": "Reject", "Aceptar": "Accept", "Expulsar": "Expel", "Cambiar nick": "Change nick",
    "Hacer co-admin": "Make co-admin", "Quitar co-admin": "Remove co-admin", "Cederle el admin": "Hand over admin", "Permitir volver": "Allow back",
    "Aprobar y repartir": "Approve and deal players", "Convocado": "Called up", "No convocado": "Not called up", "Ver": "View", "Quitar": "Remove",
    "Volver a añadir": "Add back", "Avisos": "Notifications", "Ofertas": "Offers", "Tú das": "You give", "Tú recibes": "You receive",
    "Cancelar oferta": "Cancel offer", "Enviar oferta": "Send offer", "Tus jugadores": "Your players", "Guardar convocados": "Save call-ups",
    "Todas las ligas": "All leagues", "Mis ligas": "My leagues", "Añadir una liga": "Add a league", "Contacto": "Contact",
    "pedir en oferta": "ask in offer", "dar en oferta": "give in offer", "no se puede ofrecer": "can't be offered", "nada": "nothing",
    "protegido": "protected", "cambiado": "changed", "sí": "yes", "no": "no", "sin límite": "no limit", "anulado": "cancelled",
    "admin": "admin", "co-admin": "co-admin", "Cargando…": "Loading…", "Cargando equipos…": "Loading teams…", "Cargando estado…": "Loading status…",
    "Elige tu equipo": "Choose your team", "Todas las divisiones": "All divisions", "Juego en la liga de FUMBBL": "I play in the FUMBBL league",
    "Solo juego al fantasy": "I only play the fantasy", "Subasta": "Auction", "Plantillas rivales": "Rival squads", "Últimos movimientos": "Latest moves",
    "Solicitudes pendientes": "Pending requests", "Managers": "Managers", "Ajustes de la liga": "League settings", "Consumo de hoy (plan gratuito)": "Today's usage (free plan)",
    "Lecturas": "Reads", "Escrituras": "Writes", "Peticiones al servidor": "Server requests", "Por liga (hoy)": "By league (today)", "Últimos días": "Last days",
    "⚰ Cementerio": "⚰ Graveyard", "Instalar en iPhone o iPad": "Install on iPhone or iPad", "📲 Instalar": "📲 Install", "sin pujas": "no bids",
    "no jugó": "didn't play", "no participabas": "you weren't in", "Ligas": "Leagues", "Lo pago yo": "I pay", "lo pago yo": "I pay",
  };

  const FRASES = [
    // ---- cabecera, inicio y contacto
    ["Cualquier bug, duda o sugerencia, podéis contactarme:", "Any bug, question or suggestion, contact me:"],
    ["Si quieres añadir tu liga de FUMBBL a la web, también puedes contactarme por ahí.", "If you want your FUMBBL league added to the site, contact me there too."],
    ["¿Quieres tu liga de FUMBBL aquí? Escríbeme desde la pestaña Contacto.", "Want your FUMBBL league here? Write to me from the Contact tab."],
    ["📧 Correo:", "📧 Email:"], ["Actualizado:", "Updated:"], ["Sin datos todavía", "No data yet"], ["viendo ahora", "viewing now"],
    ["managers · admin", "managers · admin"], ["grupo FUMBBL", "FUMBBL group"], ["Todavía no hay ligas.", "No leagues yet."],
    // ---- clasificacion, jornadas, plantillas, jugadores
    ["Todavía no se ha hecho el reparto de jugadores. En cuanto el admin lo lance, aquí aparecerá la clasificación.", "Players haven't been dealt yet. The standings will appear here once the admin approves managers."],
    ["Todavía no se ha hecho el reparto de jugadores.", "Players haven't been dealt yet."],
    ["Pulsa en un manager para ver su plantilla. Los ingresos se cobran al cerrarse cada jornada.", "Click a manager to see their squad. Income is paid when each round closes."],
    ["Aún no hay jornadas.", "No rounds yet."], ["partidos jugados", "matches played"], ["Buscar jugador, equipo o entrenador", "Search player, team or coach"],
    ["Se muestran los 100 primeros con el filtro y el orden actuales. Pulsa en el título de una columna para ordenar; otra vez para invertir.", "Showing the first 100 with the current filter and order. Click a column title to sort; again to reverse."],
    ["Ver la plantilla de", "View the squad of"], ["Ordenar:", "Sort:"], ["lesionado: se pierde la J", "injured: misses R"],
    ["puntos · saldo", "points · balance"], ["· plantilla", "· squad"],
    // ---- cuenta y mi liga
    ["Tu nick debe coincidir con tu nick de FUMBBL.", "Your nick must match your FUMBBL nick."], ["Tu nick de FUMBBL", "Your FUMBBL nick"],
    ["Solo se puede elegir una vez. Si te equivocas, mapache515 puede cambiarlo.", "It can only be chosen once. If you make a mistake, mapache515 can change it."],
    ["Entra con tu cuenta de Google para unirte al fantasy.", "Sign in with your Google account to join the fantasy."], ["Entra con tu cuenta.", "Sign in."],
    ["Primero elige tu nick.", "First choose your nick."], ["Esta liga todavía no está abierta.", "This league isn't open yet."],
    ["Esta liga no existe. mapache515 puede crearla desde su pestaña.", "This league doesn't exist. mapache515 can create it from their tab."],
    ["Estás dentro de", "You're in"], ["Presupuesto con el que entraste:", "Budget you joined with:"], ["Empiezas a puntuar desde la jornada", "You score from round"],
    ["Tu plantilla aparece en la pestaña Plantillas tras la próxima actualización de datos.", "Your squad appears in the Squads tab after the next data update."],
    ["Solicitud enviada. Ojo: tu nick no coincide con el entrenador de ese equipo", "Request sent. Note: your nick doesn't match that team's coach"],
    ["Solicitud enviada", "Request sent"], ["Tu solicitud para unirte a", "Your request to join"], ["está pendiente. El admin la revisará.", "is pending. The admin will review it."],
    ["Tu nick no coincide con el entrenador del equipo que elegiste", "Your nick doesn't match the coach of the team you chose"], ["El admin lo verá.", "The admin will see it."],
    ["Fuiste expulsado de esta liga. Solo el admin puede permitirte volver.", "You were expelled from this league. Only the admin can let you back in."],
    ["Tu solicitud anterior fue rechazada. Puedes volver a pedirlo.", "Your previous request was rejected. You can ask again."], ["Unirse a", "Join"],
    ["El admin aprobará tu solicitud. Al aprobarla recibirás 11 jugadores al azar.", "The admin will approve your request. You'll then receive 11 random players."],
    ["Nick guardado", "Nick saved"],
    // ---- historial y admin
    ["Todo lo que hacen mapache515, el admin y los co-admins queda aquí, a la vista de todos.", "Everything mapache515, the admin and co-admins do is logged here, visible to everyone."],
    ["Todavía no hay acciones.", "No actions yet."], ["No eres admin de esta liga.", "You're not an admin of this league."],
    ["Todo lo que hagas aquí queda en el Historial.", "Everything you do here is recorded in the Log."], ["Co-admins:", "Co-admins:"],
    ["No hay solicitudes.", "No requests."], ["Todavía no hay managers.", "No managers yet."], ["solo fantasy", "fantasy only"], ["juega con", "plays with"],
    ["(entrenador", "(coach"], ["el nick no coincide con el entrenador", "nick doesn't match the coach"], ["Expulsados:", "Expelled:"], ["(puede volver)", "(can come back)"],
    ["Cierra una jornada si quedan partidos suspendidos. Los partidos de esa jornada jugados después no puntúan. Se aplica en la próxima actualización de datos.", "Close a round if matches were cancelled. Matches of that round played later won't score. Applied in the next data update."],
    ["cerrada a mano", "closed manually"], ["Para listas (por ejemplo primas) escribe los números separados por comas. Los cambios quedan en el Historial.", "For lists (e.g. bonuses) write the numbers separated by commas. Changes are recorded in the Log."],
    ["por defecto:", "default:"], ["Ajuste guardado", "Setting saved"], ["Hecho", "Done"],
    ["aprobó a", "approved"], ["rechazó a", "rejected"], ["expulsó a", "expelled"], ["permitió volver a", "allowed back"], ["nombró co-admin a", "made co-admin"],
    ["quitó de co-admin a", "removed as co-admin"], ["cedió el puesto de admin a", "handed admin over to"], ["cerró la jornada", "closed round"], ["reabrió la jornada", "reopened round"],
    ["cambió el ajuste", "changed setting"], ["cambió el nick de", "changed the nick of"], ["borró un mensaje de", "deleted a message by"], ["creó la liga", "created the league"],
    ["en el chat", "in the chat"], ["Reparto de", "Dealt"], ["jugadores por", "players for"], ["Presupuesto", "Budget"], ["saldo", "balance"],
    ["Sus", "Their"], ["jugadores quedan libres; su dinero y su clasificación desaparecen.", "players become free; their money and standing disappear."],
    ["Los partidos de esa jornada que se jueguen después no puntúan. Se aplica en la próxima importación.", "Matches of that round played later won't score. Applied in the next import."],
    ["Puede pedir unirse otra vez y entrará como manager nuevo.", "They can request to join again as a new manager."], ["de", "from"],
    // ---- mi equipo
    ["Dinero disponible:", "Available money:"], ["comprometidos en pujas que vas ganando", "committed in bids you're winning"],
    ["Estás en negativo: no puedes fichar ni pujar, puntúas a la mitad en la clasificación y no cobras primas hasta que vuelvas a positivo.", "You're in negative: you can't sign or bid, you score half in the standings and get no bonuses until you're positive again."],
    ["Convocatoria de la", "Call-up for"], ["(en juego)", "(in play)"], ["(terminada)", "(finished)"],
    ["Jornada terminada: los convocados están bloqueados. Se muestran los puntos de cada jugador en esa jornada.", "Round finished: call-ups are locked. Each player's points in that round are shown."],
    ["Marca como mucho 11 convocados para la jornada", "Pick at most 11 call-ups for round"],
    ["Si no haces convocatoria para una jornada, se usa la de la jornada anterior.", "If you don't set call-ups for a round, the previous round's are used."],
    ["Los jugadores que ya han jugado su partido de esta jornada no se pueden cambiar.", "Players who already played this round can't be changed."],
    ["Si te faltan convocados (vendido, robado o muerto), se completa solo con tu suplente de más valor.", "If you're missing call-ups (sold, stolen or dead), your most valuable substitute fills in automatically."],
    ["En amarillo, los lesionados que se pierden el partido de esta jornada: convocarlos no da puntos.", "In yellow, injured players who miss this round's match: calling them up gives no points (they're replaced automatically)."],
    ["Lesionado: se pierde la jornada", "Injured: misses round"], ["(convocado)", "(called up)"], ["· contó", "· counted"], ["pts", "pts"],
    ["Venta rápida", "Quick sale"], ["cláusula", "clause"], ["sin revancha", "no revenge"], ["murió jugando para ti", "died playing for you"], ["puntos en total", "points in total"],
    ["Tu oferta a", "Your offer to"], ["Oferta de", "Offer from"], ["pendiente", "pending"], ["aceptada", "accepted"], ["rechazada", "rejected"], ["cancelada", "cancelled"],
    ["No tienes ofertas. Puedes hacer una desde la pestaña Mercado, en «Plantillas rivales».", "You have no offers. You can make one from the Market tab, in «Rival squads»."],
    ["No tienes jugadores.", "You have no players."], ["No estás dentro de esta liga.", "You're not in this league."], ["Convocados de la jornada", "Call-ups for round"], ["guardados", "saved"],
    ["Cláusula nueva:", "New clause:"], ["Vendido por", "Sold for"], ["terminada ·", "finished ·"],
    // ---- mercado
    ["Subasta · ronda", "Auction · round"], ["Termina en", "Ends in"], ["Salida al", "Starting at"], ["% del precio; cada puja sube al menos un", "% of price; each bid must rise at least"],
    ["Si alguien puja en las últimas", "If someone bids in the last"], ["h, ese jugador se prorroga", "h, that player is extended"], ["h más.", "h more."],
    ["Tienes", "You have"], ["libres para pujar.", "free to bid."], ["No hay jugadores en subasta.", "No players in auction."], ["Salida", "Start"], ["quedan", "left"],
    ["(prórroga)", "(extension)"], ["En las primeras semanas no se pueden pagar cláusulas.", "Clauses can't be paid in the first weeks."], ["Pagar cláusula", "Pay clause"],
    ["Hacer una oferta a", "Make an offer to"],
    ["Marca arriba «pedir en oferta» en los jugadores suyos que quieres, y aquí «dar en oferta» en los tuyos que le das. Puedes añadir dinero en cualquiera de los dos sentidos.", "Tick «ask in offer» above on their players you want, and «give in offer» here on yours. You can add money either way."],
    ["Dinero:", "Money:"], ["lo paga", "paid by"], ["Así quedaría la oferta:", "The offer would look like this:"], ["Tú recibes de", "You receive from"],
    ["No tiene jugadores.", "Has no players."], ["Todavía no hay movimientos.", "No moves yet."], ["lo gana en subasta por", "wins it at auction for"], ["lo vende rápido por", "quick-sells it for"],
    ["paga su cláusula", "pays their clause"], ["pasa de", "goes from"], ["intercambio: de", "swap: from"], ["queda libre (expulsión de", "becomes free (expulsion of"],
    ["despedido en FUMBBL;", "fired in FUMBBL;"], ["recupera", "recovers"], ["muere jugando para", "dies playing for"], ["Puja hecha. Se prorroga 24h", "Bid placed. Extended 24h"], ["Puja hecha", "Bid placed"],
    ["Fichado por", "Signed for"], ["Oferta enviada", "Offer sent"], ["Marca algún jugador", "Tick some player"],
    ["Tienes que ofrecer algo a cambio: algún jugador o dinero que pagues tú", "You must offer something in return: a player or money you pay"],
    ["Tienes que ofrecer algo a cambio: algún jugador o dinero", "You must offer something in return: a player or money"],
    ["Tienes que pedir algo a", "You must ask something from"], ["algún jugador o dinero que pague él", "a player or money they pay"], ["algún jugador o dinero", "a player or money"],
    ["entrenador", "coach"], ["puntos", "points"], ["Precio", "Price"], ["Media", "Avg"],
    // ---- chat
    ["Escribe un mensaje", "Write a message"], ["Todavía no hay mensajes.", "No messages yet."], ["borrar", "delete"],
    ["El chat está congelado hasta mañana para no pasar del límite gratuito de la web. El resto funciona con normalidad.", "The chat is frozen until tomorrow to stay within the site's free limit. Everything else works normally."],
    // ---- superadmin y avisos
    ["El código es el número del grupo de FUMBBL (por ejemplo, en fumbbl.com/p/group?op=view&group=", "The code is the FUMBBL group number (e.g. in fumbbl.com/p/group?op=view&group="],
    ["). En la siguiente importación de tu PC se cogerán los torneos del grupo que no estén terminados y se descargarán sus partidos.", "). On the next import from your PC, the group's unfinished tournaments will be picked and their matches downloaded."],
    ["código del grupo", "group code"], ["nombre de la liga", "league name"], ["pendiente de la próxima lectura", "pending next import"],
    ["Ejecuta la importación en tu PC (o espera a la diaria).", "Run the import on your PC (or wait for the daily one)."], ["Última lectura:", "Last import:"], ["partidos", "matches"],
    ["hubo errores", "there were errors"], ["(quitado)", "(removed)"], ["Torneo", "Tournament"],
    ["El día de la cuota se reinicia a medianoche de California (9:00 en España). Al llegar al 70% de lecturas, el chat se congela hasta el día siguiente.", "The quota day resets at midnight California time (9:00 in Spain). At 70% of reads, the chat freezes until the next day."],
    ["Todavía no hay datos de hoy.", "No data for today yet."], ["lecturas", "reads"], ["escrituras", "writes"], ["peticiones", "requests"], ["de", "of"],
    ["general (cuentas, ligas, uso)", "general (accounts, leagues, usage)"], ["Liga creada", "League created"], ["Se importará en la próxima lectura de tu PC.", "It will be imported on your PC's next run."],
    ["Hecho. Se aplica en la próxima importación.", "Done. Applied in the next import."], ["No tienes avisos.", "You have no notifications."],
    ["Recibir notificaciones en este dispositivo", "Get notifications on this device"], ["✅ Notificaciones activadas en este dispositivo.", "✅ Notifications enabled on this device."],
    ["✅ Notificaciones activadas.", "✅ Notifications enabled."], ["Has bloqueado las notificaciones. Puedes permitirlas en los ajustes del navegador o del móvil.", "You've blocked notifications. You can allow them in your browser or phone settings."],
    ["Este navegador no permite notificaciones.", "This browser doesn't support notifications."], ["Para recibir notificaciones en el móvil, instala primero la app (botón 📲 Instalar).", "To get notifications on your phone, install the app first (📲 Install button)."],
    ["Sin permiso no se pueden enviar notificaciones", "Without permission notifications can't be sent"], ["No se pudieron activar las notificaciones:", "Couldn't enable notifications:"],
    ["1. Abre esta web en", "1. Open this site in"], ["2. Pulsa el botón", "2. Tap the"], ["Compartir", "Share"], ["(el cuadrado con la flecha hacia arriba).", "button (the square with the up arrow)."],
    ["3. Elige", "3. Choose"], ["Añadir a pantalla de inicio", "Add to Home Screen"], ["Las notificaciones en iPhone solo funcionan con la app instalada así (iOS 16.4 o posterior).", "On iPhone, notifications only work with the app installed this way (iOS 16.4 or later)."],
    ["Instalar la web como una app", "Install the site as an app"],
    // ---- avisos del servidor
    ["te ha superado la puja por", "has outbid you for"], ["Has ganado la subasta de", "You won the auction for"], ["ha pagado la cláusula de", "paid the clause of"],
    ["y ahora es suyo. Recibes", "and now owns them. You receive"], ["te ofrece", "offers you"], ["ha aceptado tu oferta", "accepted your offer"], ["ha rechazado tu oferta", "rejected your offer"],
    ["Te han aprobado en", "You've been approved in"], ["has recibido", "you received"], ["jugadores y", "players and"], ["ha sido rechazada", "has been rejected"],
    ["ha muerto y sale de tu plantilla", "has died and leaves your squad"], ["ha sido despedido en FUMBBL: recuperas", "was fired in FUMBBL: you recover"],
    // ---- errores del servidor
    ["Tienes que iniciar sesión", "You need to sign in"], ["Sesión no válida", "Invalid session"], ["Sesión caducada, vuelve a entrar", "Session expired, sign in again"],
    ["El nick debe tener entre 2 y 30 caracteres: letras, números, punto, guion o guion bajo", "The nick must have 2-30 characters: letters, numbers, dot, hyphen or underscore"],
    ["Ya tienes nick. Solo mapache515 puede cambiarlo", "You already have a nick. Only mapache515 can change it"], ["Ese nick ya está cogido", "That nick is taken"],
    ["Esa liga no existe", "That league doesn't exist"], ["Ya estás en esta liga", "You're already in this league"], ["Tu solicitud ya está pendiente", "Your request is already pending"],
    ["Fuiste expulsado de esta liga. Solo el admin puede readmitirte", "You were expelled from this league. Only the admin can readmit you"],
    ["Elige tu equipo de la lista", "Choose your team from the list"], ["No eres admin de esta liga", "You're not an admin of this league"],
    ["Solo el admin de la liga puede hacer esto", "Only the league admin can do this"], ["Ese manager no existe en la liga", "That manager isn't in the league"],
    ["Esa solicitud no está pendiente", "That request isn't pending"], ["Ese manager no está activo", "That manager isn't active"],
    ["No se puede expulsar al admin. Primero cede el puesto", "The admin can't be expelled. Hand over the role first"],
    ["Solo un manager activo puede ser co-admin", "Only an active manager can be co-admin"], ["Solo puedes ceder el puesto a un manager activo", "You can only hand over to an active manager"],
    ["Número de jornada no válido", "Invalid round number"], ["Esa jornada ya está cerrada", "That round is already closed"], ["Esa jornada no estaba cerrada a mano", "That round wasn't closed manually"],
    ["Ajuste no válido", "Invalid setting"], ["Ese ajuste no existe", "That setting doesn't exist"], ["Tiene que ser un número", "It must be a number"],
    ["Tienen que ser números separados por comas", "They must be numbers separated by commas"], ["Solo mapache515 puede cambiar nicks", "Only mapache515 can change nicks"],
    ["No quedan suficientes jugadores libres para el reparto", "Not enough free players left to deal"],
    ["No se ha encontrado un reparto que quepa en el presupuesto. Avisa a mapache515", "No deal fits the budget. Tell mapache515"],
    ["Escribe el código del grupo de FUMBBL (el número que aparece en la dirección del grupo)", "Write the FUMBBL group code (the number in the group's address)"],
    ["Escribe el nombre de la liga", "Write the league name"], ["Ya hay una liga con ese código de FUMBBL", "There's already a league with that FUMBBL code"], ["Solo mapache515", "Only mapache515"],
    ["Primero elige tu nick", "First choose your nick"], ["Esa subasta ya ha terminado", "That auction has ended"], ["Ya vas ganando esta subasta", "You're already winning this auction"],
    ["La puja mínima es", "The minimum bid is"], ["Con saldo negativo no puedes pujar", "You can't bid with a negative balance"], ["No te llega: tienes", "Not enough: you have"],
    ["ya comprometidos en otras pujas", "already committed in other bids"], ["Alguien ha pujado a la vez. Recarga e inténtalo de nuevo", "Someone bid at the same time. Reload and try again"],
    ["Ese jugador no es tuyo", "That player isn't yours"], ["Ese jugador llegó por cláusula, traspaso o intercambio y todavía no se puede vender rápido", "That player arrived by clause, transfer or swap and can't be quick-sold yet"],
    ["La venta rápida solo está permitida al inicio de la temporada", "Quick sale is only allowed at the start of the season"],
    ["Ha cambiado algo a la vez. Recarga e inténtalo de nuevo", "Something changed at the same time. Reload and try again"], ["No tienes tanto dinero", "You don't have that much money"],
    ["Las cláusulas están desactivadas en esta liga", "Clauses are disabled in this league"], ["En las primeras semanas de la temporada no se pueden pagar cláusulas", "Clauses can't be paid in the first weeks of the season"],
    ["Ese jugador no tiene dueño", "That player has no owner"], ["Ya es tuyo", "It's already yours"], ["Ese jugador está protegido frente a cláusulas", "That player is protected against clauses"],
    ["Te lo robaron hace poco: todavía no puedes recuperarlo con su cláusula", "It was stolen from you recently: you can't get it back with its clause yet"],
    ["Ese jugador ya no está disponible", "That player is no longer available"], ["La cláusula es de", "The clause is"], ["y no te llega", "and you can't afford it"],
    ["Ese manager no está en la liga", "That manager isn't in the league"], ["No puedes hacerte una oferta a ti mismo", "You can't make an offer to yourself"],
    ["La oferta tiene que incluir algún jugador", "The offer must include some player"], ["Los intercambios están desactivados en esta liga", "Swaps are disabled in this league"],
    ["ya no es de", "no longer belongs to"], ["está protegido frente a traspasos", "is protected against transfers"], ["no tiene", "doesn't have"],
    ["Esa oferta ya no está pendiente", "That offer is no longer pending"], ["No es tu oferta", "It's not your offer"], ["Esa oferta no es para ti", "That offer isn't for you"],
    ["Respuesta no válida", "Invalid answer"], ["El chat está desactivado en esta liga", "The chat is disabled in this league"], ["Mensaje vacío", "Empty message"],
    ["Elige una jornada", "Choose a round"], ["ya ha terminado: sus convocados están bloqueados", "has finished: its call-ups are locked"], ["La jornada", "Round"],
    ["Como mucho", "At most"], ["convocados", "call-ups"], ["Solo puedes convocar jugadores de tu plantilla", "You can only call up players from your squad"],
    ["ya ha jugado su partido de la jornada", "already played their match of round"], ["no se puede cambiar", "can't be changed"],
    ["No puedes tener más de", "You can't have more than"], ["jugadores de tu propio equipo", "players from your own team"], ["No puedes fichar jugadores de tu propio equipo", "You can't sign players from your own team"],
    ["Error inesperado:", "Unexpected error:"], ["Respuesta no válida del servidor", "Invalid server response"],
    // ---- palabras sueltas dentro de textos mas largos
    ["Solicitudes pendientes", "Pending requests"], ["jugadores", "players"], ["grupo ", "group "], ["Jugadores", "Players"], ["Jugador", "Player"], ["Entrenador", "Coach"], ["Equipo", "Team"], ["Puntos", "Points"], ["Dueño", "Owner"],
    ["En juego", "In play"], ["Cerrada", "Closed"], ["Cobra", "Earns"], ["al cerrar", "on close"], ["Sin managers todavía.", "No managers yet."],
    ["sin pujas", "no bids"], ["mínimo", "minimum"], ["Saldo:", "Balance:"], ["Saldo", "Balance"], ["matches played", "matches played"],
    ["Actualizado:", "Updated:"], ["Puja de", "Bid by"], ["gana", "wins"], ["Plantilla de", "Squad of"],
    ["protegido frente a traspasos y a la cláusula de", "protected against transfers and against the clause of"],
    ["protegido frente a cláusulas y traspasos", "protected against clauses and transfers"],
    ["Desactivar notificaciones", "Turn off notifications"], ["Notificaciones desactivadas en este dispositivo", "Notifications turned off on this device"],
    ["No se pudieron desactivar las notificaciones:", "Couldn't turn off notifications:"],
    ["Comprobando sesión…", "Checking session…"],
    ["No tienes ofertas pendientes. Puedes hacer una desde la pestaña Mercado, en «Plantillas rivales».", "You have no pending offers. You can make one from the Market tab, in «Rival squads»."],
    ["Ofertas pendientes", "Pending offers"], ["Historial de ofertas", "Offer history"], ["anulada", "voided"],
    ["Ya tienes una oferta pendiente con esos mismos jugadores. Si quieres cambiar el dinero, cancela antes la anterior", "You already have a pending offer with those same players. To change the money, cancel the previous one first"],
    ["se ha anulado:", "has been voided:"], ["La oferta de", "The offer from"], ["se ha vendido", "has been sold"], ["ya ha cambiado de equipo", "has already changed team"],
    ["ya no están disponible (muerte o despido en FUMBBL)", "are no longer available (death or firing in FUMBBL)"], ["ya no está disponible (muerte o despido en FUMBBL)", "is no longer available (death or firing in FUMBBL)"],
    ["ha sido expulsado de la liga", "has been expelled from the league"], ["ha muerto: la operación se cancela", "has died: the deal is cancelled"],
    ["ya no juega en FUMBBL: la operación se cancela", "no longer plays in FUMBBL: the deal is cancelled"], ["vuelve a tu equipo:", "returns to your team:"],
    ["murió antes del", "died before the"], ["y la operación se ha deshecho", "and the deal has been undone"],
    ["Tu contraoferta a", "Your counter-offer to"], ["Contraoferta de", "Counter-offer from"], ["Contraoferta a", "Counter-offer to"], ["Enviar contraoferta", "Send counter-offer"],
    ["Contraoferta enviada", "Counter-offer sent"], ["Contraoferta", "Counter-offer"], ["contraofertada", "countered"], ["te hace una contraoferta:", "makes you a counter-offer:"],
    ["Cambia los jugadores o el dinero. La oferta original quedará en el historial como «contraofertada».", "Change the players or the money. The original offer will stay in the history as «countered»."],
    ["Mensaje para", "Message for"], ["Mensaje (opcional)", "Message (optional)"], ["(opcional)", "(optional)"], ["Pides a", "You ask from"],
    ["Gracias a", "Thanks to"], ["Fumbowl por apoyar el proyecto.", "Fumbowl for supporting the project."],
    ["Reglas de la liga", "League rules"], ["Así está configurada esta liga. Solo el admin puede cambiar las reglas, y cada cambio queda en el Historial.", "This is how this league is set up. Only the admin can change the rules, and every change is recorded in the Log."],
    ["Ajustes cambiados por el admin:", "Settings changed by the admin:"], ["(marcados en dorado, con el valor por defecto debajo).", "(marked in gold, with the default value below)."],
    ["Cómo se ganan los puntos", "How points are scored"], ["Intercepción", "Interception"], ["Partido", "Match"], ["Balón", "Ball"], ["Violencia", "Violence"], ["Penalizaciones", "Penalties"],
    ["Jugar el partido", "Playing the match"], ["Su equipo gana", "Their team wins"], ["Su equipo empata", "Their team draws"], ["Su equipo concede", "Their team concedes"],
    ["Pase completado", "Completed pass"], ["Desvío de pase", "Deflected pass"], ["KO con placaje", "KO with a block"], ["KO con falta", "KO with a foul"],
    ["Baja con placaje", "Casualty with a block"], ["Baja con falta", "Casualty with a foul"], ["Baja por otros medios", "Casualty by other means"],
    ["Extra: la baja deja lesión permanente", "Extra: casualty causes a lasting injury"], ["Extra: la baja es una muerte", "Extra: casualty is a death"],
    ["Extra: por cada subida del muerto", "Extra: per advancement of the dead player"], ["Extra: matar a un Star Player (cada 50k)", "Extra: killing a Star Player (per 50k)"],
    ["Sufrir una lesión permanente", "Suffering a lasting injury"], ["Sufrir una lesión", "Suffering an injury"], ["Morir", "Dying"],
    ["Expulsado por falta", "Sent off for fouling"], ["Expulsado por arma secreta", "Sent off for a secret weapon"], ["Cada turnover que provoca", "Each turnover caused"],
    ["Un jugador solo puntúa para ti en las jornadas en que está entre tus 11 convocados.", "A player only scores for you in rounds where they are among your 11 called-up players."],
    ["Todos los ajustes tienen su valor por defecto.", "All settings have their default value."],
    ["🗑 Borrar todos", "🗑 Delete all"], ["Borrar este aviso", "Delete this notification"], ["¿Borrar todos tus avisos? No se pueden recuperar.", "Delete all your notifications? They can't be recovered."],
    ["«Pujado» es el dinero de las subastas que vas ganando: queda reservado y no se puede usar en ofertas, cláusulas ni blindajes hasta que termine la subasta o te superen.", "«Bid» is the money in auctions you're winning: it is reserved and can't be used for offers, clauses or shielding until the auction ends or you're outbid."],
    ["Disponible", "Available"], ["Pujado", "Bid"], ["ya no tiene dinero suficiente (le quedan", "no longer has enough money (has"], ["k libres y la oferta es de", "k free and the offer is"],
    ["libres (descontando lo pujado)", "free (excluding money in bids)"], ["No tienes tanto dinero libre:", "You don't have that much free money:"], ["(descontando lo pujado)", "(excluding money in bids)"],
    ["y solo tienes", "and you only have"],
    ["Jugadores que sus dueños han puesto a la venta. Cualquiera puede comprarlos al momento por el precio indicado. Mientras no se venden, siguen jugando para su dueño.", "Players their owners have put up for sale. Anyone can buy them instantly at the listed price. Until sold, they keep playing for their owner."],
    ["Ahora mismo no hay jugadores en venta.", "There are no players for sale right now."], ["En venta por", "For sale for"], ["Quitar de la venta", "Remove from sale"], ["Poner en venta", "Put up for sale"],
    ["En venta", "For sale"], ["Lo vende", "Sold by"], ["Es tuyo", "It's yours"], ["Comprar por", "Buy for"], ["se lo compra a", "buys it from"],
    ["Jugador puesto en venta", "Player put up for sale"], ["Ya no está en venta", "No longer for sale"], ["¿Quitar a", "Remove"], ["de la venta?", "from sale?"],
    ["¿Por cuánto pones a", "How much do you want for"], ["en venta? Mínimo", "? Minimum"], ["(lo que te darían por la venta rápida). Mientras no se venda, sigue jugando para ti.", "(the quick-sale value). Until sold, the player keeps playing for you."],
    ["El precio mínimo es", "The minimum price is"], ["(lo que te darían por la venta rápida)", "(the quick-sale value)"],
    ["¿Comprar a", "Buy"], ["Pasará a ser tuyo al momento.", "They become yours instantly."], ["te ha comprado a", "bought from you"], ["ha comprado a", "bought"], ["en el mercado", "on the market"],
    ["Ese jugador ya no está en venta", "That player is no longer for sale"], ["Ese jugador no está en venta", "That player is not for sale"],
    ["está protegido frente a traspasos: todavía no se puede poner en venta", "is protected against transfers: it can't be put up for sale yet"],
    ["El precio ha cambiado: ahora es", "The price has changed: it is now"], ["Recarga y vuelve a mirarlo", "Reload and check again"], ["Con saldo negativo no puedes fichar", "You can't sign players with a negative balance"],
    ["Cuesta", "It costs"], ["la compra se cancela", "the purchase is cancelled"],
    ["⚠ Esto anulará esta oferta:", "⚠ This will void this offer:"], ["⚠ Esto anulará estas", "⚠ This will void these"], ["ofertas:", "offers:"], ["¿Seguro?", "Are you sure?"],
    [": das ", ": you give "], [": te da ", ": gives you "], [" por ", " for "],
    ["Quedará libre y saldrá en alguna subasta.", "They'll become free and go to auction."],
    ["la jornada no da puntos de clasificación, ni dinero, ni primas a nadie. Sirve para empezar el fantasy en una liga que ya ha empezado. Los puntos de los jugadores se siguen viendo.", "the round gives nobody standings points, money or bonuses. Use it to start the fantasy in a league that has already begun. Player points are still shown."],
    ["Cancelar jornada:", "Cancel round:"], ["Cancelar jornada", "Cancel round"], ["Restaurar", "Restore"], ["cancelada", "cancelled"], ["Cancelada", "Cancelled"],
    ["El admin ha cancelado esta jornada: no cuenta para la clasificación ni da dinero ni primas. Los puntos de los jugadores se pueden ver igualmente en la pestaña Jugadores.", "The admin cancelled this round: it doesn't count for the standings and gives no money or bonuses. Player points can still be seen in the Players tab."],
    ["¿Cancelar la jornada", "Cancel round"], ["No dará puntos de clasificación, ni dinero, ni primas a nadie. Se puede restaurar después.", "It will give nobody standings points, money or bonuses. It can be restored later."],
    ["¿Restaurar la jornada", "Restore round"], ["Volverá a contar para la clasificación y el dinero.", "It will count again for the standings and money."],
    ["canceló la jornada", "cancelled round"], ["restauró la jornada", "restored round"],
    ["No cuenta para la clasificación ni da dinero ni primas. Se aplica en la próxima importación.", "Doesn't count for the standings and gives no money or bonuses. Applied in the next import."],
    ["Vuelve a contar normalmente desde la próxima importación.", "Counts normally again from the next import."],
    ["Esa jornada ya está cancelada", "That round is already cancelled"], ["Esa jornada no está cancelada", "That round is not cancelled"],
    ["Temporadas terminadas", "Finished seasons"], ["temporada terminada", "season finished"], ["Temporada anterior:", "Previous season:"], ["Consultar", "View"], ["Ir a", "Go to"],
    ["Nueva temporada", "New season"], ["Nombre de la nueva temporada de", "Name of the new season of"], ["¿Empezar", "Start"],
    ["queda terminada: se puede consultar, pero ya no se importa ni se puede fichar, pujar ni hacer ofertas.", "is finished: it can be viewed, but it is no longer imported and nobody can sign, bid or make offers."],
    ["es una liga nueva con el mismo grupo de FUMBBL, las mismas reglas y el mismo admin, pero sin managers ni dinero: todos tienen que volver a pedir unirse.", "is a new league with the same FUMBBL group, the same rules and the same admin, but no managers or money: everyone has to ask to join again."],
    ["no entran en la nueva; se cogen los que estén en marcha en la próxima importación.", "are not included in the new one; the ongoing ones are picked up in the next import."], ["Los torneos de", "The tournaments of"],
    ["No se puede deshacer.", "It can't be undone."], ["Nueva temporada creada", "New season created"], ["Se importará en la próxima lectura de tu PC.", "It will be imported on your PC's next run."],
    ["Esta temporada ya ha terminado: solo se puede consultar.", "This season has finished: it can only be viewed."], ["Ir a la nueva temporada", "Go to the new season"],
    ["Esta temporada ya ha terminado: la liga solo se puede consultar", "This season has finished: the league can only be viewed"],
    ["Esta temporada ya ha terminado. Únete a la nueva temporada desde la pestaña Ligas", "This season has finished. Join the new season from the Leagues tab"],
    ["Empieza la nueva temporada de", "The new season of"], ["Entra en la pestaña Ligas y pide unirte", "is starting. Go to the Leagues tab and ask to join"],
    ["terminó la temporada", "finished the season"], ["empezó la nueva temporada", "started the new season"], ["Esa temporada ya está terminada", "That season is already finished"],
    ["Escribe el nombre de la nueva temporada", "Write the name of the new season"],
    ["No se pudo leer el consumo:", "Couldn't read usage:"], ["Reintentar", "Retry"],
    ["· ronda 1 = jornada", "· round 1 = matchday"], ["Cambiar", "Change"], ["¿La ronda 1 de este torneo será la jornada", "Round 1 of this tournament will be round"],
    ["Sus partidos se recolocarán en la próxima importación.", "Its matches will be moved in the next import."], ["Escribe la jornada en la que empieza (1 a 99)", "Write the round where it starts (1 to 99)"],
    ["Los torneos de FUMBBL que cuentan en esta liga. Los torneos nuevos del grupo (por ejemplo, unos playoffs) entran solos en la siguiente importación, y sus jornadas van detrás de las que ya hay. Si no quieres que cuenten, quítalos. Los cambios se aplican en la próxima importación.", "The FUMBBL tournaments that count in this league. New tournaments in the group (e.g. playoffs) are added automatically in the next import, and their rounds go after the existing ones. If you don't want them to count, remove them. Changes apply in the next import."],
    ["Torneos", "Tournaments"], ["Todavía no se ha hecho ninguna importación de esta liga.", "This league hasn't been imported yet."],
    ["¿Quitar este torneo de la liga? Sus partidos dejarán de contar desde la próxima importación (puntos, clasificación y dinero se recalculan).", "Remove this tournament from the league? Its matches will stop counting from the next import (points, standings and money are recalculated)."],
    ["¿Volver a añadir este torneo? Sus partidos volverán a contar desde la próxima importación.", "Add this tournament back? Its matches will count again from the next import."],
    ["¿Cambiar la jornada en la que empieza este torneo? Sus partidos se recolocarán en la próxima importación.", "Change the round where this tournament starts? Its matches will be moved in the next import."],
    ["quitó el torneo", "removed tournament"], ["volvió a añadir el torneo", "added back tournament"], ["cambió el torneo", "changed tournament"], ["su ronda 1 es la jornada", "its round 1 is round"],
    ["Sus partidos dejan de contar desde la próxima importación.", "Its matches stop counting from the next import."], ["Sus partidos vuelven a contar desde la próxima importación.", "Its matches count again from the next import."],
    ["Torneo no válido", "Invalid tournament"],
    ["Cada ronda de subasta dura", "Each auction round lasts"], ["días y la siguiente empieza justo cuando acaba la anterior. Aquí puedes mover el final de la ronda actual para que coincida con las jornadas; las siguientes rondas irán seguidas desde esa hora. Las pujas en prórroga no se tocan.", "days and the next one starts right when the previous ends. Here you can move the end of the current round to match the league rounds; the following rounds will run back to back from that time. Auctions in extension are not changed."],
    ["Subastas", "Auctions"], ["termina el", "ends on"], ["Ronda", "Round"], ["La primera ronda empezará cuando alguien abra el Mercado.", "The first round will start when someone opens the Market."],
    ["Nuevo final (hora de tu dispositivo):", "New end (your device's time):"], ["Elige una fecha y hora", "Choose a date and time"],
    ["¿La ronda de subasta actual terminará el", "The current auction round will end on"], ["Las siguientes rondas irán seguidas desde ahí.", "The following rounds will run back to back from there."],
    ["subastas cambiadas", "auctions changed"], ["cambió el fin de la ronda de subasta", "changed the end of the auction round"], ["Ahora termina el", "It now ends on"],
    ["(hora de España). Las siguientes rondas van seguidas desde ahí.", "(Spain time). The following rounds run back to back from there."],
    ["Fecha no válida", "Invalid date"], ["La fecha tiene que ser al menos dentro de una hora", "The date must be at least one hour from now"], ["Como mucho, dentro de 60 días", "At most 60 days from now"],
    ["Proyecto hecho por fans, sin ninguna relación con FUMBBL.", "Fan-made project, not affiliated with FUMBBL in any way."],
    // ---- confirmaciones
    ["¿Aceptar la oferta?", "Accept the offer?"], ["¿Rechazar la oferta?", "Reject the offer?"], ["¿Cancelar tu oferta?", "Cancel your offer?"],
    ["¿Enviar la oferta a", "Send the offer to"], ["¿Pagar la cláusula de", "Pay the clause of"], ["El jugador pasará a ser tuyo ya.", "The player becomes yours right away."],
    ["¿Vender a", "Sell"], ["por el 80% de su precio? Quedará libre y saldrá en alguna subasta.", "for 80% of their price? They'll become free and go to auction."],
    ["¿Invertir", "Invest"], ["k en blindar a", "k to shield"], ["¿Borrar este mensaje? Quedará anotado en el historial.", "Delete this message? It will be recorded in the log."],
    ["¿Aprobar a", "Approve"], ["Recibirá 11 jugadores al azar.", "They'll receive 11 random players."], ["¿Rechazar la solicitud de", "Reject the request from"],
    ["¿Expulsar a", "Expel"], ["Sus jugadores quedarán libres y su dinero y su clasificación desaparecerán. No se puede deshacer.", "Their players will be freed and their money and standing will disappear. This can't be undone."],
    ["¿Ceder el puesto de admin a", "Hand over admin to"], ["Dejarás de ser admin.", "You'll stop being admin."], ["¿Dar por terminada la jornada", "Mark round as finished"],
    ["¿Reabrir la jornada", "Reopen round"], ["Nuevo nick para", "New nick for"],
    ["¿Quitar este torneo de la liga? Sus partidos dejarán de contar desde la próxima importación.", "Remove this tournament from the league? Its matches will stop counting from the next import."],
    // ---- secciones de ajustes
    ["Puntos de los jugadores (se aplican en la siguiente importación y recalculan toda la temporada)", "Player points (applied in the next import, recalculating the whole season)"],
    ["Plantilla y reparto", "Squad and deal"], ["Dinero que cobra cada manager al terminar cada jornada (en k)", "Money each manager earns when each round ends (in k)"],
    ["Mercado: venta rápida, subasta e intercambios", "Market: quick sale, auction and swaps"], ["Cláusulas y protecciones", "Clauses and protections"],
    ["Jornada", "Round"], ["jornada", "round"], ["jugados", "played"], ["sin nick", "no nick"],
  ];
  // descripciones de los ajustes (texto completo)
  const AJUSTES = {
    "Por jugar un partido (al menos un turno en el campo).": "For playing a match (at least one turn on the pitch).", "Por cada touchdown.": "For each touchdown.",
    "Por cada pase completado.": "For each completed pass.", "Por cada intercepción.": "For each interception.", "Por cada desvío de un pase.": "For each deflected pass.",
    "Por ser elegido MVP del partido.": "For being the match MVP.", "A cada jugador que juega, si su equipo gana.": "Each player who plays, if their team wins.",
    "A cada jugador que juega, si su equipo empata.": "Each player who plays, if their team draws.", "Por dejar KO a un rival con un placaje.": "For knocking out an opponent with a block.",
    "Por dejar KO a un rival con una falta.": "For knocking out an opponent with a foul.", "Por causar una baja (lesión o muerte) con un placaje.": "For causing a casualty (injury or death) with a block.",
    "Por causar una baja con una falta.": "For causing a casualty with a foul.", "Por causar una baja con otros medios: empujón al público, puñalada, vómito, bomba, motosierra…": "For causing a casualty by other means: crowd push, stab, vomit, bomb, chainsaw…",
    "Extra si la baja causada deja una lesión permanente (pierde atributo).": "Extra if the casualty leaves a lasting injury (stat loss).", "Extra si la baja causada es una muerte.": "Extra if the casualty is a death.",
    "Extra por cada subida que tenía el jugador muerto.": "Extra for each advancement the dead player had.", "Extra por matar a un Star Player, por cada 50k de su coste (redondeo hacia abajo).": "Extra for killing a Star Player, per 50k of their cost (rounded down).",
    "Por sufrir una lesión (Badly Hurt, Seriously Hurt, Serious Injury).": "For suffering an injury (Badly Hurt, Seriously Hurt, Serious Injury).", "Por sufrir una lesión permanente que resta atributo.": "For suffering a lasting injury that reduces a stat.",
    "Por morir. Además, el jugador sale de la plantilla sin devolver dinero.": "For dying. The player also leaves the squad with no refund.", "Por ser expulsado al hacer una falta (se suma también el turnover).": "For being sent off when fouling (the turnover is also added).",
    "Por ser expulsado por arma secreta.": "For being sent off for a secret weapon.", "Por cada turnover que provoca el jugador.": "For each turnover the player causes.",
    "Presupuesto del primer manager que entra (los siguientes reciben el del manager con menos saldo + valor de plantilla).": "Budget of the first manager (later ones get that of the manager with the lowest balance + squad value).",
    "Jugadores que recibe cada manager al entrar (al azar, sin pasarse del presupuesto).": "Players each manager receives when joining (random, within budget).", "Máximo de convocados por jornada (los que puntúan).": "Max call-ups per round (those who score).",
    "Máximo de jugadores de un mismo equipo de FUMBBL en una plantilla.": "Max players from the same FUMBBL team in a squad.", "Máximo de jugadores de tu propio equipo de FUMBBL (solo si juegas en la liga). 0 = ninguno.": "Max players from your own FUMBBL team (only if you play in the league). 0 = none.",
    "Si FUMBBL despide o retira a un jugador de tu plantilla, te devuelven este porcentaje de su precio (si muere, nada).": "If FUMBBL fires or retires a player in your squad, you get back this percentage of their price (nothing if they die).",
    "Dinero fijo por cada jornada terminada.": "Fixed money for each finished round.", "Dinero por cada punto conseguido en la jornada.": "Money per point scored in the round.",
    "Primas para el 1º, 2º, 3º… de la jornada (números separados por comas).": "Bonuses for the 1st, 2nd, 3rd… of the round (numbers separated by commas).", "Primas para el último, penúltimo, antepenúltimo… de la jornada. No se acumulan: si a un puesto le tocan dos primas (pasa con pocos managers), cobra solo la mayor.": "Bonuses for the last, second-to-last… of the round. They don't stack: if a position gets two bonuses (with few managers), only the higher one is paid.",
    "Si está activo, quien tiene saldo negativo no cobra primas ni ocupa puesto.": "If on, managers with a negative balance get no bonus and take no position.", "Porcentaje del precio que cobras al vender rápido un jugador.": "Percentage of the price you get when quick-selling a player.",
    "Si está activo, la venta rápida se puede usar toda la temporada (si no, solo las 2 primeras semanas).": "If on, quick sale can be used all season (otherwise only the first 2 weeks).", "Jugadores libres que salen a subasta en cada ronda.": "Free players put up for auction each round.",
    "Días que dura cada ronda de subasta.": "Days each auction round lasts.", "Precio de salida en subasta, en porcentaje del precio del jugador.": "Auction starting price, as a percentage of the player's price.",
    "Cada puja debe superar a la anterior al menos en este porcentaje.": "Each bid must beat the previous one by at least this percentage.", "Y al menos en estos k.": "And by at least this many k.",
    "Si alguien puja en las últimas horas, el contador vuelve a las horas indicadas abajo.": "If someone bids in the last hours, the timer goes back to the hours below.", "Horas de la prórroga.": "Extension hours.",
    "Permite intercambios de jugadores entre managers (con o sin dinero).": "Allows player swaps between managers (with or without money).", "Con saldo negativo, porcentaje de puntos que cuentan en la clasificación (el dinero se cobra entero).": "With a negative balance, percentage of points that count in the standings (money is paid in full).",
    "Permite pagar la cláusula de un jugador de otro manager para quedártelo al momento.": "Allows paying another manager's player clause to take them instantly.", "La cláusula es el precio del jugador multiplicado por este número (más el blindaje).": "The clause is the player's price times this number (plus shielding).",
    "Lo que cuesta subir 1k la cláusula de tu jugador.": "Cost of raising your player's clause by 1k.", "Porcentaje del pago de la cláusula que no llega al dueño anterior (0 = lo cobra entero).": "Percentage of the clause payment the previous owner doesn't receive (0 = gets it all).",
    "Días que un jugador recién llegado (por subasta, cláusula, traspaso o intercambio) está protegido frente a cláusulas y traspasos. Los de cláusula, traspaso o intercambio tampoco se pueden vender rápido en ese tiempo.": "Days a newly arrived player (by auction, clause, transfer or swap) is protected against clauses and transfers. Those from a clause, transfer or swap also can't be quick-sold during that time.",
    "Días que, tras un robo por cláusula, el anterior dueño no puede recuperarlo y el nuevo no puede venderlo.": "Days after a clause steal during which the former owner can't take them back and the new one can't sell them.",
    "Días desde el inicio de la temporada en los que no se pueden pagar cláusulas.": "Days from the season start during which clauses can't be paid.", "Activa el chat de la liga.": "Enables the league chat.",
  };
  const ORDENADAS = FRASES.filter(([es]) => es.length > 2).sort((a, b) => b[0].length - a[0].length);

  function traducir(t) {
    if (!t || window.IDIOMA !== "en") return t;
    const limpio = t.trim();
    if (!limpio) return t;
    if (EXACTO[limpio]) return t.replace(limpio, EXACTO[limpio]);
    if (AJUSTES[limpio]) return t.replace(limpio, AJUSTES[limpio]);
    let r = t;
    for (const [es, en] of ORDENADAS) if (r.includes(es)) r = r.split(es).join(en);
    return r.replace(/(\d+) de (\d+)/g, "$1 of $2");
  }
  window.traducir = traducir;

  function recorrer(nodo) {
    if (window.IDIOMA !== "en") return;
    if (nodo.nodeType === 3) { const n = traducir(nodo.nodeValue); if (n !== nodo.nodeValue) nodo.nodeValue = n; return; }
    if (nodo.nodeType !== 1 || nodo.tagName === "SCRIPT" || nodo.tagName === "STYLE") return;
    for (const a of ["placeholder", "title"]) if (nodo.hasAttribute && nodo.hasAttribute(a)) { const n = traducir(nodo.getAttribute(a)); if (n !== nodo.getAttribute(a)) nodo.setAttribute(a, n); }
    if (nodo.tagName === "TEXTAREA") return;   // lo que escribe el usuario no se traduce
    if (nodo.tagName === "INPUT" && (nodo.type === "button" || nodo.type === "submit")) nodo.value = traducir(nodo.value);
    for (const h of nodo.childNodes) recorrer(h);
  }

  if (idioma === "en") {
    document.documentElement.lang = "en";
    const obs = new MutationObserver((cambios) => { for (const c of cambios) { if (c.type === "characterData") recorrer(c.target); else c.addedNodes.forEach(recorrer); } });
    const arrancar = () => { recorrer(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true }); };
    if (document.body) arrancar(); else document.addEventListener("DOMContentLoaded", arrancar);
    const conf = window.confirm.bind(window), prom = window.prompt.bind(window);
    window.confirm = (m) => conf(traducir(m));
    window.prompt = (m, d) => prom(traducir(m), d);
  }

  // boton ES / EN en la cabecera
  function boton() {
    const h = document.querySelector("header");
    if (!h || document.getElementById("botonIdioma")) return;
    const b = document.createElement("button");
    b.id = "botonIdioma"; b.className = "btn sec"; b.style.cssText = "padding:4px 10px;font-size:13px";
    b.textContent = idioma === "en" ? "ES" : "EN";
    b.title = idioma === "en" ? "Ver en español" : "View in English";
    b.onclick = () => { try { localStorage.setItem("idioma", idioma === "en" ? "es" : "en"); } catch (e) { /* nada */ } location.reload(); };
    h.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boton); else boton();
})();
