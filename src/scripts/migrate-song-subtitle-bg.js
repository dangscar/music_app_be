import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Song from "../models/song.model.js";

async function migrate() {
  try {
    await connectDB();

    const [subtitleResult, bgResult] = await Promise.all([
      Song.updateMany(
        { subtitleUrl: { $exists: false } },
        { $set: { subtitleUrl: null } }
      ),
      Song.updateMany(
        {
          $or: [
            { backgroundColor: { $exists: false } },
            { backgroundColor: null },
            { backgroundColor: "" },
          ],
        },
        { $set: { backgroundColor: "#121212" } }
      ),
    ]);

    console.log(
      `Cập nhật subtitleUrl: tìm thấy ${subtitleResult.matchedCount}, đã sửa ${subtitleResult.modifiedCount} bài hát.`
    );
    console.log(
      `Cập nhật backgroundColor: tìm thấy ${bgResult.matchedCount}, đã sửa ${bgResult.modifiedCount} bài hát.`
    );
  } catch (error) {
    console.error("Lỗi khi migrate:", error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

migrate();
