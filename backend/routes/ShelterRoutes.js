const express = require("express");
const router = express.Router();
const { getShelters, createShelter, updateShelter, deleteShelter } = require("../controllers/ShelterController");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

router.get("/", getShelters);
router.post("/", auth, admin, createShelter);
router.put("/:id", auth, admin, updateShelter);
router.delete("/:id", auth, admin, deleteShelter);

module.exports = router;
