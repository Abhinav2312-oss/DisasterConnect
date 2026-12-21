const express = require("express");
const router = express.Router();
const { dashboardStats, getVolunteers, approveVolunteer } = require("../controllers/adminController");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

// Protected by authentication and admin role verification
router.get("/stats", auth, admin, dashboardStats);
router.get("/volunteers", auth, admin, getVolunteers);
router.put("/approve-volunteer/:id", auth, admin, approveVolunteer);

module.exports = router;