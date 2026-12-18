const GpsLocation = require("../models/GpsLocation");
const { createArrivalService } = require("./arrivalService");
const { emitToRoute } = require("../realtime/socket");
const { SOCKET_EVENTS } = require("../constants");

const arrivalService = createArrivalService();

/**
 * Stores a GPS fix, detects a stop arrival, and broadcasts both to the
 * route's Socket.IO room.
 */
async function ingestLocation({ routeId, busNumber, lat, lon }) {
  await GpsLocation.create({ lat, lon, route: routeId });

  const arrival = await arrivalService.recordArrivalIfAtStop({ routeId, busNumber, lat, lon });
  if (arrival) emitToRoute(routeId, SOCKET_EVENTS.ARRIVAL_UPDATE, arrival);

  emitToRoute(routeId, SOCKET_EVENTS.GPS_UPDATE, { routeId, lat, lon, timestamp: new Date() });
  return { arrival };
}

function getLatestLocation(routeId) {
  return GpsLocation.findOne({ route: routeId }).sort({ timestamp: -1 }).lean();
}

function getLocationsForRoute(routeId, date) {
  const query = { route: routeId };
  if (date) {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setHours(23, 59, 59, 999);
    query.timestamp = { $gte: start, $lte: end };
  }
  return GpsLocation.find(query).sort({ timestamp: 1 }).select("lat lon timestamp stopName route").lean();
}

module.exports = { ingestLocation, getLatestLocation, getLocationsForRoute };
