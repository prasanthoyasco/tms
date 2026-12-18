import { z } from "zod";

// ===============================
// Enum for Project Status
// ===============================
const projectStatusEnum = z.enum(
  ["Not Started", "In Progress", "Completed", "On Hold", "Cancelled"],
  {
    required_error: "Project status is required",
  }
);

// ===============================
// ✅ Create Project Schema
// ===============================
export const createProjectSchema = z.object({
  name: z
    .string({ required_error: "Project name is required" })
    .min(3, "Project name must be at least 3 characters")
    .max(100, "Project name cannot exceed 100 characters"),

  description: z.string().optional(),

  start_date: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  end_date: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  given_enddate: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  status: projectStatusEnum.optional(),

  timetaken: z.string().optional(), // HH:mm:ss (TIME)

  project_lead: z
    .string({ required_error: "Project lead is required" })
    .uuid("Invalid project lead ID"),

  is_active: z.boolean().optional().default(true),

  created_by: z.string().uuid().optional(),
  created_by_name: z.string().optional(),
  created_by_email: z.string().email().optional(),

  team_members: z
    .preprocess((val) => {
      if (typeof val === "string") {
        try {
          return JSON.parse(val);
        } catch (e) {
          return [];
        }
      }
      return val;
    }, z.array(z.string()).optional())
    .optional(),
});

// ===============================
// ✅ Update Project Schema
// ===============================
export const updateProjectSchema = z.object({
  name: z.string().min(3).max(100).optional(),

  description: z.string().optional(),

  start_date: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  end_date: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  given_enddate: z
    .preprocess(
      (val) => (val ? new Date(val) : undefined),
      z.date().optional()
    )
    .optional(),

  status: projectStatusEnum.optional(),

  timetaken: z.string().optional(),

  project_lead: z.string().uuid("Invalid project lead ID").optional(),

  is_active: z.boolean().optional(),

  updated_by: z.string().uuid().optional(),
  updated_by_name: z.string().optional(),
  updated_by_email: z.string().email().optional(),

  team_members: z
    .preprocess((val) => {
      if (typeof val === "string") {
        try {
          return JSON.parse(val);
        } catch (e) {
          return [];
        }
      }
      return val;
    }, z.array(z.string()).optional())
    .optional(),
});
