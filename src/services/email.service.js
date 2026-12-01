import nodemailer from "nodemailer";

/**
 * Tạo Nodemailer transporter từ biến môi trường.
 * Hỗ trợ cấu hình SMTP tổng quát (SMTP_HOST/PORT/USER/PASS) hoặc Gmail (EMAIL_USER/EMAIL_PASS).
 */
function createTransporter() {
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;

  if (!user || !pass) {
    throw new Error(
      "Email service is not configured. Please set SMTP_USER and SMTP_PASS (or EMAIL_USER and EMAIL_PASS) in .env"
    );
  }

  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT) || 587;
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      auth: { user, pass },
    });
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
}

/**
 * Gửi mã OTP xác thực email (đăng ký hoặc quên mật khẩu).
 */
export async function sendOtpEmail(
  toEmail,
  otpCode,
  expiresInMinutes = 5,
  purpose = "register"
) {
  const transporter = createTransporter();
  const fromAddress =
    process.env.SMTP_FROM || process.env.SMTP_USER || process.env.EMAIL_USER;

  const isResetPassword = purpose === "reset_password";
  const subject = isResetPassword
    ? "Mã OTP đặt lại mật khẩu MusicApp"
    : "Mã OTP xác thực đăng ký tài khoản MusicApp";
  const heading = isResetPassword
    ? "Đặt lại mật khẩu tài khoản"
    : "Xác thực email đăng ký tài khoản";
  const description = isResetPassword
    ? "Sử dụng mã OTP bên dưới để đặt lại mật khẩu tài khoản MusicApp:"
    : "Sử dụng mã OTP bên dưới để hoàn tất đăng ký tài khoản MusicApp:";

  await transporter.sendMail({
    from: `"MusicApp" <${fromAddress}>`,
    to: toEmail,
    subject,
    text: `Mã OTP của bạn là: ${otpCode}. Mã có hiệu lực trong ${expiresInMinutes} phút. Không chia sẻ mã này cho bất kỳ ai.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="margin-top: 0; color: #111827;">${heading}</h2>
        <p style="color: #4b5563;">${description}</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 6px; text-align: center; padding: 16px; margin: 20px 0; background: #f3f4f6; border-radius: 8px; color: #111827;">
          ${otpCode}
        </div>
        <p style="color: #6b7280; font-size: 14px;">Mã có hiệu lực trong <strong>${expiresInMinutes} phút</strong>. Nếu bạn không yêu cầu thao tác này, vui lòng bỏ qua email này.</p>
      </div>
    `,
  });
}
