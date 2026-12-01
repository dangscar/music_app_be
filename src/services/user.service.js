import bcrypt from "bcrypt";
import crypto from "crypto";
import User from "../models/user.model.js";
import Otp from "../models/otp.model.js";
import BlacklistedToken from "../models/blacklistedToken.model.js";
import jwt from "jsonwebtoken";
import { sendOtpEmail } from "./email.service.js";

const OTP_EXPIRES_MINUTES = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

function normalizeEmail(email) {
  if (!email || typeof email !== "string") {
    throw new Error("Email is required");
  }
  const normalized = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(normalized)) {
    throw new Error("Invalid email format");
  }
  return normalized;
}

function generateToken(user) {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
}

async function verifyOtpRecord(email, otp, { purpose = "register", consume = false } = {}) {
  const normalizedEmail = normalizeEmail(email);
  if (!otp || (typeof otp !== "string" && typeof otp !== "number")) {
    throw new Error("OTP is required");
  }

  const record = await Otp.findOne({ email: normalizedEmail, purpose });
  if (!record || record.expiresAt < new Date()) {
    throw new Error("OTP is invalid or has expired. Please request a new OTP");
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await Otp.deleteOne({ _id: record._id });
    throw new Error("Too many failed OTP attempts. Please request a new OTP");
  }

  const isMatch = await bcrypt.compare(String(otp).trim(), record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    await record.save();
    throw new Error("Invalid OTP");
  }

  if (consume) {
    await Otp.deleteOne({ _id: record._id });
  }

  return normalizedEmail;
}

async function issueOtp(normalizedEmail, purpose) {
  const existingOtp = await Otp.findOne({ email: normalizedEmail });
  if (existingOtp) {
    const elapsedMs = Date.now() - existingOtp.lastSentAt.getTime();
    const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
    if (elapsedMs < cooldownMs) {
      const remainingSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
      throw new Error(`Please wait ${remainingSeconds}s before requesting a new OTP`);
    }
  }

  const otpCode = crypto.randomInt(100000, 1000000).toString();
  const otpHash = await bcrypt.hash(otpCode, 10);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRES_MINUTES * 60 * 1000);

  await Otp.findOneAndUpdate(
    { email: normalizedEmail },
    {
      purpose,
      otpHash,
      attempts: 0,
      lastSentAt: now,
      expiresAt,
    },
    { upsert: true, new: true }
  );

  await sendOtpEmail(normalizedEmail, otpCode, OTP_EXPIRES_MINUTES, purpose);

  return {
    email: normalizedEmail,
    expiresInMinutes: OTP_EXPIRES_MINUTES,
  };
}

export async function sendRegistrationOtp(email) {
  const normalizedEmail = normalizeEmail(email);

  const existingUser = await User.exists({ email: normalizedEmail });
  if (existingUser) {
    throw new Error("Email is already registered");
  }

  return issueOtp(normalizedEmail, "register");
}

export async function verifyRegistrationOtp(email, otp) {
  const normalizedEmail = await verifyOtpRecord(email, otp, {
    purpose: "register",
    consume: false,
  });
  return {
    email: normalizedEmail,
    verified: true,
  };
}

export async function sendForgotPasswordOtp(email) {
  const normalizedEmail = normalizeEmail(email);

  const existingUser = await User.exists({ email: normalizedEmail });
  if (!existingUser) {
    throw new Error("Email is not registered");
  }

  return issueOtp(normalizedEmail, "reset_password");
}

export async function verifyForgotPasswordOtp(email, otp) {
  const normalizedEmail = await verifyOtpRecord(email, otp, {
    purpose: "reset_password",
    consume: false,
  });
  return {
    email: normalizedEmail,
    verified: true,
  };
}

export async function resetPasswordWithOtp(email, otp, newPassword) {
  if (!newPassword || typeof newPassword !== "string") {
    throw new Error("New password is required");
  }

  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new Error("User not found");
  }

  await verifyOtpRecord(normalizedEmail, otp, {
    purpose: "reset_password",
    consume: true,
  });

  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();

  return {
    email: normalizedEmail,
  };
}

export async function logoutUser(token) {
  if (!token) {
    throw new Error("Token is required");
  }

  const decoded = jwt.decode(token);
  const expiresAt = decoded?.exp
    ? new Date(decoded.exp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await BlacklistedToken.findOneAndUpdate(
    { token },
    { token, expiresAt },
    { upsert: true, new: true }
  );

  return true;
}

export async function createUser(data) {
  const { otp, ...userData } = data;

  if (!userData.password) {
    throw new Error("Password is required");
  }
  if (!userData.username) {
    throw new Error("Username is required");
  }

  const normalizedEmail = normalizeEmail(userData.email);
  const trimmedUsername = userData.username.trim();

  const existingUser = await User.findOne({
    $or: [{ email: normalizedEmail }, { username: trimmedUsername }],
  });
  if (existingUser) {
    if (existingUser.email === normalizedEmail) {
      throw new Error("Email is already registered");
    }
    throw new Error("Username is already taken");
  }

  // Xác thực và tiêu hủy OTP trước khi tạo tài khoản
  await verifyOtpRecord(normalizedEmail, otp, { consume: true });

  const hashedPassword = await bcrypt.hash(userData.password, 10);

  const user = await User.create({
    ...userData,
    email: normalizedEmail,
    username: trimmedUsername,
    password: hashedPassword,
  });

  const token = generateToken(user);
  const userObject = user.toObject();
  delete userObject.password;

  return {
    user: userObject,
    token,
  };
}

export async function getUserById(id) {
    return User.findById(id);
}

export async function updateUserById(id, data) {
    const allowedFields = ["username", "avatar"];
    const updateData = {};

    // Chỉ cho phép cập nhật các trường được phép
    for (const field of allowedFields) {
        if (data[field] !== undefined) {
            updateData[field] = data[field];
        }
    }

    // Xử lý đổi mật khẩu
    if (data.newPassword) {
        if (!data.currentPassword) {
            throw new Error("Current password is required to change password");
        }

        const user = await User.findById(id).select("+password");
        if (!user) {
            throw new Error("User not found");
        }

        const isMatch = await bcrypt.compare(data.currentPassword, user.password);
        if (!isMatch) {
            throw new Error("Current password is incorrect");
        }

        updateData.password = await bcrypt.hash(data.newPassword, 10);
    }

    if (Object.keys(updateData).length === 0) {
        throw new Error("No valid fields to update");
    }

    const updatedUser = await User.findByIdAndUpdate(
        id,
        { $set: updateData },
        { new: true, runValidators: true }
    );

    if (!updatedUser) {
        throw new Error("User not found");
    }

    return updatedUser;
}

export async function getUsers({ page = 1, limit = 10 }) {
    page = Number(page);
    limit = Number(limit);

    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
        User.find()
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        User.countDocuments()
    ]);

    return {
        users,
        pagination: {
            page,
            limit,
            totalItems: total,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page < Math.ceil(total / limit),
            hasPrevPage: page > 1,
        },
    };
}

export async function loginUser(email, password) {
    const user = await User.findOne({ email }).select("+password");

    if (!user) {
        throw new Error("Invalid email or password");
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
        throw new Error("Invalid email or password");
    }

    const token = generateToken(user);
    const userObject = user.toObject();
    delete userObject.password;

    return {
        user: userObject,
        token,
    };
}


