const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");
const { authLimiter } = require("../middleware/rateLimit");

const router = express.Router();

router.post("/login", authLimiter, authController.login);
router.post("/change-password", authLimiter, authController.changePassword);
router.post("/forgot-password/request-otp", authLimiter, authController.requestOtp);
router.post("/forgot-password/verify-otp", authLimiter, authController.verifyOtpAndResetPassword);
router.get("/me", authenticate, authController.me);
router.get("/student/route", authenticate, authController.getStudentRoute);

module.exports = router;
