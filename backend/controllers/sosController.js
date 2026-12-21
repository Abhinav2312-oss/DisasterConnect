const SOS = require("../models/SOS");

exports.createSOS = async (req, res) => {
    try {
        if (req.user.role !== "citizen") {
            return res.status(403).json({ message: "Only citizens can send an SOS request" });
        }
        const latitude = Number(req.body.latitude);
        const longitude = Number(req.body.longitude);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
            !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
            return res.status(400).json({ message: "Valid latitude and longitude are required" });
        }
        const sos = await SOS.create({
            citizen: req.user.id,
            latitude,
            longitude
        });

        if (global.io) {
            global.io.emit("new-sos", sos);
        }
        res.status(201).json(sos);
    }
    catch (error) {
        res.status(500).json({
            message: error.message
        });

    }
};

exports.getAllSOS = async (req, res) => {
    try {
        const filter = req.user.role === "citizen" ? { citizen: req.user.id } : {};
        const sosRequests = await SOS.find(filter)
            .populate("citizen", "name email")
            .populate("volunteer", "name")
            .sort({ createdAt: -1 });
        res.json(sosRequests);

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
}

exports.acceptSOS = async (req, res) => {
    try {
        if (req.user.role !== "volunteer") {
            return res.status(403).json({ message: "Only volunteers can accept SOS requests" });
        }
        const sos = await SOS.findOneAndUpdate(
            { _id: req.params.id, status: "Pending" },
            { $set: { volunteer: req.user.id, status: "Accepted" } },
            { new: true, runValidators: true }
        ).populate([
            { path: "citizen", select: "name email" },
            { path: "volunteer", select: "name" }
        ]);
        if (!sos) {
            const existing = await SOS.findById(req.params.id);
            if (!existing) return res.status(404).json({ message: "SOS request not found" });
            return res.status(409).json({ message: "This SOS request has already been accepted" });
        }
        if (global.io) {
            const event = { _id: sos._id, status: sos.status };
            global.io.emit("sos-accepted", event);
            global.io.emit("sos accepted", event);
        }
        res.json(sos);
    } catch (error) {
        res.status(error.name === "CastError" ? 400 : 500).json({
            message: error.message
        });
    }
};

exports.completeSOS = async (req, res) => {
    try {
        if (req.user.role !== "volunteer") {
            return res.status(403).json({ message: "Only volunteers can complete SOS requests" });
        }
        const sos = await SOS.findOneAndUpdate(
            {
                _id: req.params.id,
                volunteer: req.user.id,
                status: { $in: ["Accepted", "In Progress"] }
            },
            { $set: { status: "Completed" } },
            { new: true, runValidators: true }
        ).populate([
            { path: "citizen", select: "name email" },
            { path: "volunteer", select: "name" }
        ]);
        if (!sos) {
            const existing = await SOS.findById(req.params.id);
            if (!existing) return res.status(404).json({ message: "SOS request not found" });
            if (String(existing.volunteer) !== req.user.id) {
                return res.status(403).json({ message: "This SOS request is assigned to another volunteer" });
            }
            return res.status(409).json({ message: "This SOS request cannot be completed in its current state" });
        }
        if (global.io) global.io.emit("sos-completed", { _id: sos._id, status: sos.status });
        res.json(sos);
    } catch (error) {
        res.status(error.name === "CastError" ? 400 : 500).json({ message: error.message });
    }
};