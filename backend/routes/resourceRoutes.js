const express = require("express");

const router = express.Router();
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

const {

    addResource,
    getResources,
    updateResource,
    deleteResource

}
    =
    require("../controllers/resourceController");

router.post("/", auth, admin, addResource);

router.get("/", getResources);

router.put("/:id", auth, admin, updateResource);
router.delete("/:id", auth, admin, deleteResource);

module.exports = router;