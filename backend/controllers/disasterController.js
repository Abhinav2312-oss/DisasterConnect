const Disaster = require("../models/Disaster");
const axios = require("axios");
const FormData = require("form-data");
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

// Simple Rule-Engine for resource recommendations
function getRecommendations(type, severity) {
    let multiplier = 1;
    if (severity === "Medium") multiplier = 1.5;
    if (severity === "High" || severity === "Critical") multiplier = 2.5;

    let base = {};
    const t = (type || "").toLowerCase();
    if (t.includes("flood")) {
        base = { "Food Packets": 1000, "Water Bottles": 2000, "Blankets": 500, "Rescue Boats": 20, "Volunteers Required": 50 };
    } else if (t.includes("fire")) {
        base = { "Water Tankers": 5, "First Aid Kits": 100, "Blankets": 200, "Volunteers Required": 30 };
    } else if (t.includes("earthquake")) {
        base = { "Food Packets": 1500, "Water Bottles": 3000, "Medicines": 1000, "Blankets": 1000, "Ambulances": 10, "Volunteers Required": 80 };
    } else if (t.includes("cyclone")) {
        base = { "Food Packets": 2000, "Water Bottles": 4000, "Blankets": 1500, "Rescue Boats": 10, "Volunteers Required": 100 };
    } else {
        base = { "Food Packets": 500, "Water Bottles": 1000, "Blankets": 200, "Volunteers Required": 20 };
    }

    const result = {};
    for (const key in base) {
        result[key] = Math.round(base[key] * multiplier);
    }
    return result;
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

async function sendEmailAlert(disaster) {
    try {
        if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS || !process.env.ALERT_EMAIL) {
            console.info("Email alert skipped: EMAIL_USER, EMAIL_PASS, and ALERT_EMAIL must be configured.");
            return;
        }

        const transporter = nodemailer.createTransport({
            service: process.env.EMAIL_SERVICE || "gmail",
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
        const appUrl = (process.env.APP_URL || "http://localhost:5000").replace(/\/+$/, "");
        const mailOptions = {
            from: `"DisasterConnect Emergency Center" <${process.env.EMAIL_USER}>`,
            to: process.env.ALERT_EMAIL,
            subject: `Emergency Alert: New ${disaster.severity} Severity ${String(disaster.type).replace(/[\r\n]/g, " ")} Reported`,
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #ddd; border-radius: 10px; background-color: #fcfcfc;">
                    <h2 style="color: #ef4444; margin-top: 0;">🚨 Disaster Connect Notification</h2>
                    <p>A new emergency situation has been reported on the platform:</p>
                    <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                        <tr style="background-color: #f3f4f6;"><td style="padding: 8px; font-weight: bold;">Title</td><td style="padding: 8px;">${escapeHtml(disaster.title)}</td></tr>
                        <tr><td style="padding: 8px; font-weight: bold;">Type</td><td style="padding: 8px;">${escapeHtml(disaster.type)}</td></tr>
                        <tr style="background-color: #f3f4f6;"><td style="padding: 8px; font-weight: bold;">Severity</td><td style="padding: 8px; color: #ef4444; font-weight: bold;">${escapeHtml(disaster.severity)}</td></tr>
                        <tr><td style="padding: 8px; font-weight: bold;">Location</td><td style="padding: 8px;">Lat: ${disaster.latitude.toFixed(4)}, Lng: ${disaster.longitude.toFixed(4)}</td></tr>
                        <tr style="background-color: #f3f4f6;"><td style="padding: 8px; font-weight: bold;">Description</td><td style="padding: 8px;">${escapeHtml(disaster.description)}</td></tr>
                    </table>
                    <p style="margin-top: 20px;">Please check the <a href="${appUrl}/map.html">Live Map</a> or log in to the admin panel for resource deployment.</p>
                </div>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        console.log("Email sent: %s", info.messageId);
    } catch (error) {
        console.error("Nodemailer error:", error);
    }
}

exports.createDisaster = async (req, res) => {
    try {
        const latitude = Number(req.body.latitude);
        const longitude = Number(req.body.longitude);
        if (!req.body.title || !req.body.description || !req.body.type) {
            return res.status(400).json({ message: "Title, description, and type are required" });
        }
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
            !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
            return res.status(400).json({ message: "Valid latitude and longitude are required" });
        }
        let detectedType = req.body.type;
        let detectedSeverity = req.body.severity || "Low";
        let aiConfidence = 0;
        let aiPredicted = false;

        // If an image was uploaded, query the Python AI Flask Service for auto-detection
        if (req.file && req.body.aiAutoDetect === "true" && process.env.AI_SERVICE_URL) {
            try {
                console.log("Sending image to AI classification service...");
                const form = new FormData();
                const imagePath = path.join(__dirname, "../uploads/", req.file.filename);
                form.append("image", fs.createReadStream(imagePath));

                const aiServiceUrl = process.env.AI_SERVICE_URL.replace(/\/+$/, "");
                const response = await axios.post(`${aiServiceUrl}/predict`, form, {
                    headers: form.getHeaders(),
                    timeout: 5000 // 5s timeout
                });

                if (response.data && response.data.prediction) {
                    detectedType = response.data.prediction;
                    aiConfidence = response.data.confidence;
                    aiPredicted = true;
                    console.log(`AI Classification Success: Type=${detectedType}, Confidence=${(aiConfidence * 100).toFixed(1)}%`);
                    
                    // Simple heuristic to set severity if AI predicts it
                    if (response.data.severity) {
                        detectedSeverity = response.data.severity;
                    }
                }
            } catch (aiError) {
                console.warn("AI service call failed, falling back to manual input. Error:", aiError.message);
            }
        }

        const newDisaster = await Disaster.create({
            title: req.body.title,
            description: req.body.description,
            type: detectedType,
            severity: detectedSeverity,
            latitude: Number(req.body.latitude),
            longitude: Number(req.body.longitude),
            image: req.file ? req.file.filename : " ",
            reportedBy: req.user.id
        });

        // Calculate resources recommended via rule-engine
        const recommendations = getRecommendations(newDisaster.type, newDisaster.severity);

        // Emit Socket Event for real-time dashboard updates
        if (global.io) {
            global.io.emit("new-disaster", {
                ...newDisaster.toObject(),
                recommendations
            });
        }

        // Send Email notifications asynchronously
        sendEmailAlert(newDisaster);

        res.status(201).json({
            ...newDisaster.toObject(),
            recommendations,
            aiClassification: aiPredicted ? {
                type: detectedType,
                confidence: aiConfidence
            } : null
        });
    } catch (error) {
        const status = error.name === "ValidationError" || error.name === "CastError" ? 400 : 500;
        res.status(status).json({
            message: error.message
        });
    }
};

exports.getDisaster = async (req, res) => {
    try {
        const disasters = await Disaster.find().populate("reportedBy", "name email");
        
        // Append recommendations dynamically to each disaster
        const disastersWithRecommendations = disasters.map(disaster => {
            const recommendations = getRecommendations(disaster.type, disaster.severity);
            return {
                ...disaster.toObject(),
                recommendations
            };
        });

        res.json(disastersWithRecommendations);
    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

exports.verifyDisaster = async (req, res) => {
    try {
        const updatedDisaster = await Disaster.findByIdAndUpdate(
            req.params.id,
            { status: "Verified" },
            { new: true, runValidators: true }
        );
        
        if (!updatedDisaster) {
            return res.status(404).json({ message: "Disaster not found" });
        }

        const recommendations = getRecommendations(updatedDisaster.type, updatedDisaster.severity);

        if (global.io) {
            global.io.emit("disaster-verified", {
                ...updatedDisaster.toObject(),
                recommendations
            });
        }

        res.json({
            ...updatedDisaster.toObject(),
            recommendations
        });
    } catch (error) {
        const status = error.name === "CastError" || error.name === "ValidationError" ? 400 : 500;
        res.status(status).json({
            message: error.message
        });
    }
};

exports.resolveDisaster = async (req, res) => {
    try {
        const updatedDisaster = await Disaster.findOneAndUpdate(
            { _id: req.params.id, status: "Verified" },
            { $set: { status: "Resolved" } },
            { new: true, runValidators: true }
        );
        if (!updatedDisaster) {
            const existing = await Disaster.findById(req.params.id);
            if (!existing) return res.status(404).json({ message: "Disaster not found" });
            return res.status(409).json({ message: "Only verified incidents can be resolved" });
        }
        if (global.io) global.io.emit("disaster-resolved", updatedDisaster);
        res.json(updatedDisaster);
    } catch (error) {
        const status = error.name === "CastError" || error.name === "ValidationError" ? 400 : 500;
        res.status(status).json({ message: error.message });
    }
};