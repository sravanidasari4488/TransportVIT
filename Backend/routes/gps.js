const express = require("express");
const gpsController = require("../controllers/gpsController");
const { requireDeviceKey } = require("../middleware/auth");

const router = express.Router();

// Written by the tracker hardware only.
router.get("/update_location", requireDeviceKey, gpsController.updateLocation); // legacy GSM firmware
router.post("/update_location", requireDeviceKey, gpsController.updateLocation);

// Read by the app.
router.get("/latest_location/:route", gpsController.getLatestLocation);
router.get("/all_locations/:route", gpsController.getAllLocations);

module.exports = router;
