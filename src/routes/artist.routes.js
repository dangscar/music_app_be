import { Router } from "express";
import { verifyToken } from "../middlewares/auth.middleware.js";
import {
  createArtistController,
  deleteArtistController,
  getArtistController,
  getArtistsController,
  updateArtistController,
} from "../controllers/artist.controller.js";

const router = Router();

router.post("/", createArtistController);
router.get("/", getArtistsController);
router.get("/:id", verifyToken, getArtistController);
router.put("/:id", updateArtistController);
router.patch("/:id", updateArtistController);
router.delete("/:id", deleteArtistController);

export default router;