const express = require("express");

const router = express.Router();

const auth = require("../middleware/authMiddleware");

const upload = require("../middleware/uploadMiddleware");

const { createDisaster, getDisaster, verifyDisaster, resolveDisaster } = require("../controllers/disasterController");
const admin = require("../middleware/adminMiddleware");

router.post("/", auth, upload.single("image"), createDisaster);
router.get("/", getDisaster);
router.put("/verify/:id", auth, admin, verifyDisaster);
router.put("/resolve/:id", auth, admin, resolveDisaster);


module.exports = router;
