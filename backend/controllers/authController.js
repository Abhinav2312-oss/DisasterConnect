const User = require("../models/User.js");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

exports.registerUser = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        const role = req.body.role || "citizen";
        if (!name || !email || !password) {
            return res.status(400).json({ message: "Name, email, and password are required" });
        }
        if (String(password).length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters" });
        }
        if (!["citizen", "volunteer"].includes(role)) {
            return res.status(400).json({ message: "Role must be citizen or volunteer" });
        }
        const normalizedEmail = String(email).trim().toLowerCase();
        const existingUser = await User.findOne({ email: normalizedEmail });

        if (existingUser) {
            return res.status(400).json({
                message: "An account with this email already exists"
            });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        await User.create({
            name: String(name).trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role,
            approved: role === "citizen"
        });

        res.status(201).json({
            message: role === "volunteer"
                ? "Registration submitted. An administrator must approve your volunteer account before you can sign in."
                : "Registration successful. You can now sign in."
        });
    } catch (error) {
        const status = error.code === 11000 ? 400 : error.name === "ValidationError" ? 400 : 500;
        res.status(status).json({
            message: error.message
        });
    }
};


exports.loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }
        const normalizedEmail = String(email).trim().toLowerCase();
        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(400).json({
                message: "Invalid email or password"
            });
        }
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({
                message: "Invalid email or password"
            });
        }
        if (user.role === "volunteer" && !user.approved) {
            return res.status(403).json({
                message: "Volunteer account is awaiting admin approval"
            });
        }
        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "7d"
            }
        );
        res.status(200).json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    }
    catch (error) {
        res.status(500).json({
            message: error.message
        });
    }

};


