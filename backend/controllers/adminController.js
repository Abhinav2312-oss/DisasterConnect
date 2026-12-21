const User = require("../models/User");
const Disaster = require("../models/Disaster");
const SOS = require("../models/SOS");
const Resource = require("../models/Resource");
const Shelter = require("../models/Shelter");

exports.dashboardStats = async (req, res) => {
    try {
        const users = await User.countDocuments();
        const disasters = await Disaster.countDocuments();
        
        // Count active pending SOS requests
        const sos = await SOS.countDocuments({ status: "Pending" });
        
        // Let's add extra stats for our premium analytics panel
        const volunteersCount = await User.countDocuments({ role: "volunteer" });
        const approvedVolunteersCount = await User.countDocuments({ role: "volunteer", approved: true });
        const resolvedDisastersCount = await Disaster.countDocuments({ status: "Resolved" });
        const activeMissionsCount = await SOS.countDocuments({ status: "Accepted" });
        
        // Count shelters and resource summary
        const sheltersCount = await Shelter.countDocuments();
        const resources = await Resource.find();
        const totalResources = resources.reduce((acc, curr) => acc + curr.quantity, 0);

        res.json({
            users,
            disasters,
            sos,
            volunteersCount,
            approvedVolunteersCount,
            resolvedDisastersCount,
            activeMissionsCount,
            sheltersCount,
            totalResources
        });
    } catch (error) {
        res.status(error.name === "CastError" ? 400 : 500).json({ message: error.message });
    }
};

exports.getVolunteers = async (req, res) => {
    try {
        const volunteers = await User.find({ role: "volunteer" }).select("-password");
        res.json(volunteers);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.approveVolunteer = async (req, res) => {
    try {
        const volunteer = await User.findOneAndUpdate(
            { _id: req.params.id, role: "volunteer", approved: { $ne: true } },
            { $set: { approved: true } },
            { new: true, runValidators: true }
        ).select("-password");
        
        if (!volunteer) {
            return res.status(404).json({ message: "Pending volunteer not found" });
        }
        
        res.json({
            message: "Volunteer approved successfully",
            volunteer
        });
    } catch (error) {
        res.status(error.name === "CastError" ? 400 : 500).json({ message: error.message });
    }
};