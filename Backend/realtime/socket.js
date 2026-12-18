const { Server } = require("socket.io");
const { SOCKET_EVENTS, routeRoom } = require("../constants");

let io = null;

const routeIdFrom = (payload) => {
  const raw = typeof payload === "string" ? payload : payload && payload.routeId;
  return typeof raw === "string" && raw.trim() ? raw.trim().toUpperCase() : null;
};

/** Attaches Socket.IO to the HTTP server. Clients join one room per bus route. */
function initSocket(httpServer, allowedOrigins) {
  io = new Server(httpServer, {
    cors: { origin: allowedOrigins.length ? allowedOrigins : false, methods: ["GET", "POST"] },
  });

  io.on("connection", (socket) => {
    socket.on(SOCKET_EVENTS.JOIN_ROUTE, (payload) => {
      const routeId = routeIdFrom(payload);
      if (!routeId) return;
      socket.join(routeRoom(routeId));
      socket.emit(SOCKET_EVENTS.ROUTE_JOINED, { routeId, room: routeRoom(routeId) });
    });

    socket.on(SOCKET_EVENTS.LEAVE_ROUTE, (payload) => {
      const routeId = routeIdFrom(payload);
      if (routeId) socket.leave(routeRoom(routeId));
    });
  });

  return io;
}

/** Emits an event to every client subscribed to the route. No-op before initSocket. */
function emitToRoute(routeId, event, payload) {
  if (io) io.to(routeRoom(routeId)).emit(event, payload);
}

module.exports = { initSocket, emitToRoute };
