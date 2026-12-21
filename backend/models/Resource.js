const mongoose = require("mongoose");

const resourceSchema = new mongoose.Schema({

    name: {
        type: String,
        required: true
    },

    quantity: {
        type: Number,
        default: 0,
        min: 0
    },

    unit: {
        type: String,
        trim: true
    }

}, {
    timestamps: true
});

module.exports =
    mongoose.model(
        "Resource",
        resourceSchema
    );