// Values shared across controllers, services and the socket layer.

const ROLES = Object.freeze({
  ADMIN: "admin",
  FACULTY: "faculty",
  STUDENT: "student",
});

// A bus counts as "at a stop" when it is within this many meters.
const ARRIVAL_RADIUS_METERS = 50;

const SOCKET_EVENTS = Object.freeze({
  JOIN_ROUTE: "join-route",
  LEAVE_ROUTE: "leave-route",
  ROUTE_JOINED: "route-joined",
  ARRIVAL_UPDATE: "arrival-update",
  GPS_UPDATE: "gps-update",
});

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_ROUNDS = 10;

const routeRoom = (routeId) => `route-${String(routeId).toUpperCase()}`;

module.exports = {
  ROLES,
  ARRIVAL_RADIUS_METERS,
  SOCKET_EVENTS,
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  MIN_PASSWORD_LENGTH,
  BCRYPT_ROUNDS,
  routeRoom,
};
