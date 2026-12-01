import jwt from "jsonwebtoken";
import BlacklistedToken from "../models/blacklistedToken.model.js";

export const verifyToken = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Access token is missing or invalid format (Bearer <token>)",
            });
        }

        const token = authHeader.split(" ")[1];
        const isBlacklisted = await BlacklistedToken.exists({ token });
        if (isBlacklisted) {
            return res.status(401).json({
                success: false,
                message: "Token has been logged out",
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        req.user = decoded;
        req.token = token;
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token",
        });
    }
};

export const optionalAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            const token = authHeader.split(" ")[1];
            const isBlacklisted = await BlacklistedToken.exists({ token });
            if (!isBlacklisted) {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                req.user = decoded;
                req.token = token;
            }
        }
        next();
    } catch (error) {
        // Token không hợp lệ thì bỏ qua, coi như khách vãng lai
        next();
    }
};

