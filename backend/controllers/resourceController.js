const Resource = require("../models/Resource");

exports.addResource = async (req, res) => {
    try {
        const { name, quantity, unit } = req.body;
        if (!name || !Number.isFinite(Number(quantity)) || Number(quantity) < 0) {
            return res.status(400).json({ message: "Name and a non-negative quantity are required" });
        }
        const resource = await Resource.create({
            name: String(name).trim(),
            quantity: Number(quantity),
            unit: unit ? String(unit).trim() : ""
        });
        res.status(201).json(resource);
    } catch (error) {
        res.status(error.name === "ValidationError" ? 400 : 500).json({ message: error.message });
    }
};

exports.getResources = async (req, res) => {
    try {
        const resources = await Resource.find().sort({ name: 1 });
        res.json(resources);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.updateResource = async (req, res) => {
    try {
        const updates = {};
        if (req.body.name !== undefined) updates.name = String(req.body.name).trim();
        if (req.body.quantity !== undefined) {
            const quantity = Number(req.body.quantity);
            if (!Number.isFinite(quantity) || quantity < 0) {
                return res.status(400).json({ message: "Quantity must be a non-negative number" });
            }
            updates.quantity = quantity;
        }
        if (req.body.unit !== undefined) updates.unit = String(req.body.unit).trim();

        const resource = await Resource.findByIdAndUpdate(
            req.params.id,
            { $set: updates },
            { new: true, runValidators: true }
        );
        if (!resource) return res.status(404).json({ message: "Resource not found" });
        res.json(resource);
    } catch (error) {
        const status = error.name === "ValidationError" || error.name === "CastError" ? 400 : 500;
        res.status(status).json({ message: error.message });
    }
};

exports.deleteResource = async (req, res) => {
    try {
        const resource = await Resource.findByIdAndDelete(req.params.id);
        if (!resource) return res.status(404).json({ message: "Resource not found" });
        res.json({ message: "Resource deleted successfully" });
    } catch (error) {
        res.status(error.name === "CastError" ? 400 : 500).json({ message: error.message });
    }
};