import mongoose from "mongoose";

const blacklistedTokenSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // Tự động xóa khi token hết hạn
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export default mongoose.model("BlacklistedToken", blacklistedTokenSchema);
