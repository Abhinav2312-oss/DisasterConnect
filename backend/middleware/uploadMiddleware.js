const multer = require("multer");
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");

const uploadDirectory = path.join(__dirname, "..", "uploads");
fs.mkdirSync(uploadDirectory, { recursive: true });

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDirectory);
    },
    filename: function (req, file, cb) {
        const extensions = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
            "image/gif": ".gif"
        };
        cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${extensions[file.mimetype]}`);
    }
});

module.exports = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mimetype)) {
            return cb(new Error("Only image uploads are supported"));
        }
        cb(null, true);
    }
});