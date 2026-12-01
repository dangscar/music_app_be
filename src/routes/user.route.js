import { Router } from "express";
import {
    register,
    sendOtp,
    verifyOtp,
    getUser,
    getAllUsers,
    login,
    getMe,
    updateMe,
} from "../controllers/user.controller.js";
import { verifyToken } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/send-otp", sendOtp);
router.post("/verify-otp", verifyOtp);
router.post("/login", login);
router.post("/", register);

router.get("/me", verifyToken, getMe);
router.patch("/me", verifyToken, updateMe);
router.get("/:id", getUser);
router.get("/", getAllUsers);

export default router;