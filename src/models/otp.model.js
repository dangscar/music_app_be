import mongoose from "mongoose";

const otpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true,
    },
    purpose: {
      type: String,
      enum: ["register", "reset_password"],
      default: "register",
    },
    otpHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastSentAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // Tự động xóa document khi hết hạn
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export default mongoose.model("Otp", otpSchema);
