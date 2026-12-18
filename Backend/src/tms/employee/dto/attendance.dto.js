import { z } from "zod";

/**
 * Helpers
 */
const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;
const isoRegex = /^\d{4}-\d{2}-\d{2}T/;

const isValidTime = (val) => {
  if (typeof val !== "string") return false;
  if (timeRegex.test(val)) return true;
  if (isoRegex.test(val)) return !isNaN(new Date(val));
  return false;
};

const toDateOnly = (val) => {
  if (!val) return undefined;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const d = new Date(val);
    if (!isNaN(d)) return d.toISOString().slice(0, 10);
  }
  return undefined;
};

/**
 * Single check-in / check-out object
 */
const checkTimeSchema = z.object({
  check_in: z.string().refine(isValidTime).optional(),
  check_out: z.string().refine(isValidTime).optional(),
});

/**
 * CREATE ATTENDANCE
 */
export const createAttendanceSchema = z.object({
  employee_id: z.string().uuid().optional(),

  date: z
    .preprocess((v) => toDateOnly(v), z.string())
    .refine(Boolean, "Invalid date"),

  // supports: check_in, check_out, sign_in, sign_out
  action: z.enum(["check_in", "check_out", "sign_in", "sign_out"]).optional(),

  time: z.string().optional(),

  check_in: z.string().optional(),
  check_out: z.string().optional(),

  check_time: z.array(checkTimeSchema).optional(),

  duration_hours: z.number().optional(),
  sign_in: z.string().optional(),
  sign_out: z.string().optional(),

  is_active: z.boolean().optional(),
});

/**
 * UPDATE ATTENDANCE
 */
export const updateAttendanceSchema = z.object({
  date: z.preprocess((v) => toDateOnly(v), z.string()).optional(),

  check_time: z.array(checkTimeSchema).optional(),

  check_in: z.string().optional(),
  check_out: z.string().optional(),

  duration_hours: z.number().optional(),
  sign_in: z.string().optional(),
  sign_out: z.string().optional(),

  is_active: z.boolean().optional(),
});
