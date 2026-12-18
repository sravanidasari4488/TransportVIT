const express = require("express");
const { authenticate, requireRole, requireSelfOrAdmin } = require("../middleware/auth");
const { ROLES } = require("../constants");

const router = express.Router();
const adminOnly = [authenticate, requireRole(ROLES.ADMIN)];
const userController = require("../controllers/userController");

router.post("/create-or-update", adminOnly, userController.createOrUpdateUser);
router.get("/", adminOnly, userController.getAllUsers);
router.put("/:regNo/preferences", authenticate, requireSelfOrAdmin(), userController.updateUserPreferences);
router.put("/:regNo", adminOnly, userController.updateUserByRegNo);
router.get("/:regNo", authenticate, requireSelfOrAdmin(), userController.getUserByRegNo);
router.delete("/bulk", adminOnly, userController.bulkDeleteByRoute);
router.delete("/:userId/delete", adminOnly, userController.deleteUser);

module.exports = router;
