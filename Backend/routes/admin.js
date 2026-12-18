const express = require("express");
const {
  uploadStudentsCsv,
  listUploads,
  viewUpload,
  updateUpload,
  deleteUpload,
} = require("../controllers/adminController");

const { authenticate, requireRole } = require("../middleware/auth");
const { ROLES } = require("../constants");

const router = express.Router();

// Everything below is admin-only.
router.use(authenticate, requireRole(ROLES.ADMIN));

router.post("/upload-students-csv", uploadStudentsCsv);
router.post("/upload-csv", uploadStudentsCsv);
router.get("/files", listUploads);
router.get("/files/:id", viewUpload);
router.put("/files/:id", updateUpload);
router.delete("/files/:id", deleteUpload);

module.exports = router;