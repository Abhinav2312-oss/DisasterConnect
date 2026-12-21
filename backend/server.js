const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const connectDB = require("./config/db");
const http = require("http");
const path = require("path");
const mongoose = require("mongoose");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

// Routes
const authRoutes = require("./routes/authRoutes.js");
const userRoutes = require("./routes/userRoutes.js");
const disasterRoutes = require("./routes/disasterRoutes.js");
const sosRoutes = require("./routes/sosRoutes");
const shelterRoutes = require("./routes/ShelterRoutes");
const adminRoutes = require("./routes/adminRoutes");
const resourceRoutes = require("./routes/resourceRoutes");

dotenv.config();

// Connect to Database
connectDB();

const app = express();

// Rate Limiting Security Middleware
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: { message: "Too many requests from this IP, please try again later" }
});

app.use("/api", limiter);
app.use(helmet({
    contentSecurityPolicy: false // Disable CSP for easier integration with Leaflet tiles in development
}));
app.use(cors());
app.use(express.json());

// Serving uploaded files
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(express.static(path.join(__dirname, "..", "frontend")));

app.use("/api", (req, res, next) => {
    if (req.path === "/health") {
        return next();
    }
    if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({
            message: "Database unavailable",
            database: "disconnected"
        });
    }
    next();
});

// Mount Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/disasters", disasterRoutes);
app.use("/api/sos", sosRoutes);
app.use("/api/shelters", shelterRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/resources", resourceRoutes);

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error("Request failed:", error.message);
    if (error instanceof multer.MulterError) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ message: error.message });
    }
    if (error.message === "Only image uploads are supported") {
        return res.status(400).json({ message: error.message });
    }
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Invalid JSON request body" });
    }
    res.status(500).json({ message: "Internal server error" });
});

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
});

app.get("/api/health", (req, res) => {
    const states = ["disconnected", "connected", "connecting", "disconnecting"];
    res.json({
        status: "ok",
        database: states[mongoose.connection.readyState] || "unknown",
        uptime: process.uptime()
    });
});

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*"
    }
});

global.io = io;

io.on("connection", (socket) => {
    console.log("User Connected");
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (token) {
        try {
            const user = jwt.verify(token, process.env.JWT_SECRET);
            socket.data.isVolunteer = user.role === "volunteer";
        } catch (error) {
            socket.emit("socket-auth-error", { message: "Invalid session; reconnect after signing in." });
            socket.disconnect(true);
            return;
        }
    }

    socket.on("volunteer-location", (data) => {
        if (!socket.data.isVolunteer) {
            socket.emit("volunteer-location-error", { message: "Only signed-in volunteers may share a location." });
            return;
        }
        if (!data || typeof data.latitude !== "number" || !Number.isFinite(data.latitude) ||
            data.latitude < -90 || data.latitude > 90 ||
            typeof data.longitude !== "number" || !Number.isFinite(data.longitude) ||
            data.longitude < -180 || data.longitude > 180) {
            socket.emit("volunteer-location-error", { message: "A valid latitude and longitude are required." });
            return;
        }
        socket.broadcast.emit("volunteer-location-updated", {
            volunteerId: socket.id,
            latitude: data.latitude,
            longitude: data.longitude
        });
    });

    socket.on("disconnect", () => {
        if (socket.data.isVolunteer) {
            socket.broadcast.emit("volunteer-location-removed", { volunteerId: socket.id });
        }
        console.log("User Disconnected");
    });
});

server.listen(PORT, () => {
    console.log(`Server running on ${PORT}`);
});

module.exports = { app, server };
