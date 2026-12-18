const defaultModels = {
  BusRoute: require("../models/BusRoute"),
  Arrival: require("../models/Arrival"),
};
const { findNearestStop: defaultFindNearestStop } = require("../utils/distanceUtils");
const { ARRIVAL_RADIUS_METERS } = require("../constants");

/** Formats a Date as "hh:mm:ss AM/PM" (24h clock converted to 12h). */
function formatTime12Hour(date) {
  const hours = date.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hours % 12 || 12)}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${ampm}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Builds the arrival-detection service. Dependencies are injectable so the
 * logic can be unit-tested without a database.
 */
function createArrivalService({
  BusRoute = defaultModels.BusRoute,
  Arrival = defaultModels.Arrival,
  findNearestStop = defaultFindNearestStop,
  radiusMeters = ARRIVAL_RADIUS_METERS,
} = {}) {
  /**
   * Records an arrival if the bus is within range of a stop that has not yet
   * been logged today for this route.
   * @returns {Promise<object|null>} the arrival payload, or null if nothing new
   */
  async function recordArrivalIfAtStop({ routeId, busNumber, lat, lon, now = new Date() }) {
    const busRoute = await BusRoute.findOne({ routeId });
    if (!busRoute || !busRoute.stops || busRoute.stops.length === 0) return null;

    const stop = findNearestStop(lat, lon, busRoute.stops, radiusMeters);
    if (!stop) return null;

    const dayStart = startOfDay(now);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const alreadyLogged = await Arrival.findOne({
      routeId,
      stopName: stop.name,
      arrivalTimestamp: { $gte: dayStart, $lt: dayEnd },
    });
    if (alreadyLogged) return null;

    const arrival = new Arrival({
      routeId,
      busNumber: busNumber || busRoute.vehicle?.number || "UNKNOWN",
      stopName: stop.name,
      scheduledTime: stop.scheduledTime || "N/A",
      actualTime: formatTime12Hour(now),
      location: { lat, lng: lon },
      source: "gps-auto",
    });
    await arrival.save();

    return {
      routeId,
      stopName: stop.name,
      scheduledTime: arrival.scheduledTime,
      actualTime: arrival.actualTime,
      arrivalTimestamp: arrival.arrivalTimestamp,
      delay: arrival.delay,
      status: arrival.status,
    };
  }

  return { recordArrivalIfAtStop };
}

module.exports = { createArrivalService, formatTime12Hour };
