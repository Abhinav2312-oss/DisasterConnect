const Shelter = require("../models/Shelter");

exports.getShelters = async (req, res) => {
    try {
        const shelters = await Shelter.find().sort({ name: 1 });
        res.json(shelters);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.createShelter = async (req, res) => {
    try {
        const shelter = await Shelter.create(req.body);
        if (global.io) global.io.emit("shelters-updated");
        res.status(201).json(shelter);
    } catch (error) {
        const status = error.name === "ValidationError" || error.name === "CastError" ? 400 : 500;
        res.status(status).json({ message: error.message });
    }
};

exports.updateShelter = async (req, res) => {
    try {
        const existing = await Shelter.findById(req.params.id);
        if (!existing) {
            return res.status(404).json({ message: "Shelter not found" });
        }
        const capacity = req.body.capacity === undefined ? existing.capacity : Number(req.body.capacity);
        const availableBeds = req.body.availableBeds === undefined ? existing.availableBeds : Number(req.body.availableBeds);
        if (!Number.isFinite(capacity) || !Number.isFinite(availableBeds) ||
            capacity < 0 || availableBeds < 0 || availableBeds > capacity) {
            return res.status(400).json({ message: "Available beds must be between zero and total capacity" });
        }
        const updates = {};
        for (const field of ["name", "capacity", "availableBeds", "latitude", "longitude", "contact"]) {
            if (req.body[field] !== undefined) updates[field] = req.body[field];
        }
        const shelter = await Shelter.findByIdAndUpdate(
            req.params.id,
            { $set: updates },
            { new: true, runValidators: true }
        );
        if (global.io) global.io.emit("shelters-updated");
        res.json(shelter);
    } catch (error) {
        const status = error.name === "ValidationError" || error.name === "CastError" ? 400 : 500;
        res.status(status).json({ message: error.message });
    }
};

exports.deleteShelter = async (req, res) => {
    try {
        const shelter = await Shelter.findByIdAndDelete(req.params.id);
        if (!shelter) {
            return res.status(404).json({ message: "Shelter not found" });
        }
        if (global.io) global.io.emit("shelters-updated");
        res.json({ message: "Shelter deleted successfully" });
    } catch (error) {
        res.status(error.name === "CastError" ? 400 : 500).json({ message: error.message });
    }
};