const gpsService = require("../services/gpsService");
const { asyncHandler, HttpError } = require("../middleware/errorHandler");

const parseCoordinate = (value, name, limit) => {
  const n = Number(value);
  if (value === undefined || value === "" || !Number.isFinite(n) || Math.abs(n) > limit) {
    throw new HttpError(400, `${name} must be a number between -${limit} and ${limit}`);
  }
  return n;
};

// Accepts query params (legacy GET from the GSM tracker) or a JSON body (POST).
exports.updateLocation = asyncHandler(async (req, res) => {
  const input = { ...req.query, ...req.body };
  if (!input.route) throw new HttpError(400, "route is required");

  const lat = parseCoordinate(input.lat, "lat", 90);
  const lon = parseCoordinate(input.lon, "lon", 180);
  const routeId = String(input.route).trim().toUpperCase();

  await gpsService.ingestLocation({ routeId, busNumber: input.busNumber, lat, lon });
  res.json({ success: true, lat, lon, route: routeId });
});

exports.getLatestLocation = asyncHandler(async (req, res) => {
  const data = await gpsService.getLatestLocation(req.params.route.toUpperCase());
  res.json(data || {});
});

exports.getAllLocations = asyncHandler(async (req, res) => {
  const locations = await gpsService.getLocationsForRoute(req.params.route.toUpperCase(), req.query.date);
  res.json(locations);
});
