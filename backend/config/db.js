const mongoose = require('mongoose');

const connectDB = async () => {
    if (!process.env.MONGO_URI) {
        console.error("MongoDB configuration is missing (MONGO_URI)");
        return false;
    }

    try {
        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 10000
        });
        console.log("MongoDB Connected");
        return true;
    } catch (err) {
        console.error(`MongoDB connection failed: ${err.message}`);
        return false;
    }
};

module.exports = connectDB;
