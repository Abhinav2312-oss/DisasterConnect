const mongoose = require("mongoose");

const shelterSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    capacity: {
        type: Number,
        required: true,
        min: 0
    },
    availableBeds: {
        type: Number,
        required: true,
        min: 0
    },
    latitude: {
        type: Number,
        required: true,
        min: -90,
        max: 90
    },
    longitude: {
        type: Number,
        required: true,
        min: -180,
        max: 180
    },
    contact: {
        type: String,
        trim: true
    }
}, {
    timestamps: true,
    validateBeforeSave: true
});

shelterSchema.pre("validate", function () {
    if (this.availableBeds > this.capacity) {
        this.invalidate("availableBeds", "Available beds cannot exceed capacity");
    }
});

module.exports = mongoose.model("Shelter", shelterSchema);