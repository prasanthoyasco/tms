import { z } from "zod";

// Enum for department
const departmentEnum = z.enum(
  ["HR", "Finance", "IT", "Operations", "Marketing", "Sales"],
  {
    required_error: "Department is required",
  }
);

// ===============================
// ✅ Create Employee Schema
// ===============================
export const createEmployeeSchema = z.object({
  name: z
    .string({ required_error: "Employee name is required" })
    .min(3, "Name must be at least 3 characters")
    .max(100, "Name cannot exceed 100 characters"),

  email: z
    .string({ required_error: "Email is required" })
    .email("Invalid email address"),

  phone: z
    .string()
    .regex(/^[0-9]{10,15}$/, "Phone number must be 10–15 digits")
    .optional(),

  image_url: z.string().url("Invalid image URL").optional(),

  position: z.string().max(100).optional(),

  department: departmentEnum.optional(),

  hire_date: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  is_active: z.boolean().optional().default(true),

  created_by: z.string().uuid().optional(),
  created_by_name: z.string().optional(),
  created_by_email: z.string().email().optional(),
});

// ===============================
// ✅ Update Employee Schema
// ===============================
export const updateEmployeeSchema = z.object({
  name: z.string().min(3).max(100).optional(),

  email: z.string().email("Invalid email address").optional(),

  phone: z.string().regex(/^[0-9]{10,15}$/).optional(),

  image_url: z.string().url("Invalid image URL").optional(),

  position: z.string().max(100).optional(),

  department: departmentEnum.optional(),

  hire_date: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  is_active: z.boolean().optional(),

  updated_by: z.string().uuid().optional(),
  updated_by_name: z.string().optional(),
  updated_by_email: z.string().email().optional(),
});
