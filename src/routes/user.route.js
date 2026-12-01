import { Router } from "express";
import {
    register,
    sendOtp,
    verifyOtp,
    forgotPasswordSendOtp,
    forgotPasswordVerifyOtp,
    resetPassword,
    getUser,
    getAllUsers,
    login,
    logout,
    getMe,
    updateMe,
} from "../controllers/user.controller.js";
import { verifyToken } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/send-otp", sendOtp);
router.post("/verify-otp", verifyOtp);
router.post("/forgot-password/send-otp", forgotPasswordSendOtp);
router.post("/forgot-password/verify-otp", forgotPasswordVerifyOtp);
router.post("/reset-password", resetPassword);
router.post("/login", login);
router.post("/logout", verifyToken, logout);
router.post("/", register);

router.get("/me", verifyToken, getMe);
router.patch("/me", verifyToken, updateMe);
router.get("/:id", getUser);
router.get("/", getAllUsers);

export default router;