const express = require("express");

const router = express.Router();
const auth = require("../middleware/authMiddleware");

const { createSOS, getAllSOS, acceptSOS, completeSOS } = require("../controllers/sosController");

router.post("/", auth, createSOS);

router.get("/", auth, getAllSOS);

router.put("/accept/:id", auth, acceptSOS);
router.put("/complete/:id", auth, completeSOS);

module.exports = router;