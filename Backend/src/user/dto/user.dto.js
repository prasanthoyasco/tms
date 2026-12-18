import { z } from "zod";

export const registerSchema = {
  body: z.object({
    username: z.string().min(3).max(50),
    email: z.string().email(),
    password: z.string().min(8, "Password must be at least 8 characters").max(255),
    phone: z.string().regex(/^\d{10}$/),
    role: z.enum(["Super Admin", "Admin", "employee"]),
  }),
};

export const userLoginSchema = {
  body: z.object({
    identifier: z
      .string()
      .min(3)
      .refine(
        (val) => {
          const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
          const isPhone = /^\d{10}$/.test(val);
          return isEmail || isPhone;
        },
        {
          message: "Identifier must be a valid email or 10-digit phone number",
        }
      ),
    password: z.string().min(1).max(255),
    totpCode: z.string().trim().min(6).max(8).optional(),
  }),
};

export const updateUserSchema = {
  body: z.object({
    username: z.string().min(3).max(50).optional(),
    email: z.string().email().optional(),
    phone: z.string().regex(/^\d{10}$/).optional(),
    role: z.enum(["Super Admin", "Admin", "employee"]).optional(),
  }),
};

export const refreshTokenSchema = {
  body: z.object({
    refreshToken: z.string().min(1, "Refresh token is required"),
  }),
};

export const changePasswordSchema = {
  body: z.object({
    oldPassword: z.string().min(1, "Old password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(255),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().email("Valid email is required"),
  }),
};

export const resetPasswordSchema = {
  body: z.object({
    email: z.string().email("Valid email is required"),
    otp: z.string().min(4).max(10),
    otp_token: z.string().uuid().optional(),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(255),
  }),
};

export const userPreferencesSchema = {
  body: z.object({
    email_notifications: z.boolean().optional(),
    task_notifications: z.boolean().optional(),
    mention_notifications: z.boolean().optional(),
    attendance_reminders: z.boolean().optional(),
    daily_digest: z.enum(["off", "morning", "evening"]).optional(),
    timezone: z.string().min(1).max(64).optional(),
    preferences_json: z.record(z.any()).optional(),
  }),
};

export const updateProfileSchema = {
  body: z.object({
    username: z.string().trim().min(3).max(50).optional(),
    phone: z.string().regex(/^\d{10}$/, "Phone must be a 10-digit number").optional(),
  }),
};

export const totpVerifySchema = {
  body: z.object({
    code: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit code"),
  }),
};
