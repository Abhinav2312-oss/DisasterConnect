const dotenv = require("dotenv");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

dotenv.config();

async function createAdmin() {
    const email = process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    const name = process.env.ADMIN_NAME || "Administrator";

    if (!process.env.MONGO_URI || !email || !password) {
        throw new Error("Set MONGO_URI, ADMIN_EMAIL, and ADMIN_PASSWORD in the backend environment.");
    }
    if (password.length < 12) {
        throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
    }

    await mongoose.connect(process.env.MONGO_URI);
    const existing = await User.findOne({ email });
    if (existing && existing.role !== "admin") {
        throw new Error("An account with ADMIN_EMAIL already exists and is not an administrator.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    if (existing) {
        existing.name = name;
        existing.password = hashedPassword;
        existing.approved = true;
        await existing.save();
    } else {
        await User.create({
            name,
            email,
            password: hashedPassword,
            role: "admin",
            approved: true
        });
    }
    console.log(`Administrator account ready for ${email}`);
}

createAdmin()
    .catch(error => {
        console.error(`Administrator setup failed: ${error.message}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    });
