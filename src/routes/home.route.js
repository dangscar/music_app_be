import { Router } from "express";
import {
  getHomeRecommendationsController,
  getRandomPaginatedHomeController,
} from "../controllers/home.controller.js";
import { optionalAuth } from "../middlewares/auth.middleware.js";

const router = Router();

// GET /api/home
router.get("/", optionalAuth, getHomeRecommendationsController);

// GET /api/home/recommendations (alias)
router.get("/recommendations", optionalAuth, getHomeRecommendationsController);

// GET /api/home/discover & /api/home/random (đề xuất ngẫu nhiên phân trang)
router.get("/discover", optionalAuth, getRandomPaginatedHomeController);
router.get("/random", optionalAuth, getRandomPaginatedHomeController);

export default router;

