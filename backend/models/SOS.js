const mongoose = require("mongoose");

const sosSchema = new mongoose.Schema(
    {
        citizen: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        volunteer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        latitude: {
            type: Number,
            required: true
        },
        longitude: {
            type: Number,
            required: true
        },
        status: {
            type: String,
            enum: ["Pending", "Accepted", "In Progress", "Completed"],
            default: "Pending"
        }

    },
    {
        timestamps: true,
    }

)
module.exports = mongoose.model("SOS", sosSchema);