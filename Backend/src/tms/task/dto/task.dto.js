import { z } from "zod";

const taskStatusEnum = z.enum(
  ["Not Started", "In Progress", "Completed", "On Hold", "Cancelled"],
  { required_error: "Task status is required" }
);

const taskPriorityEnum = z.enum(["Low", "Medium", "High"], {
  required_error: "Task priority is required",
});

const timeHHMMSS = z
  .string()
  .regex(/^([0-1]\d|2[0-3]):([0-5]\d):([0-5]\d)$/, {
    message: "Time must be in HH:mm:ss format",
  });

function normalizeStringArrayInput(val) {
  if (val === undefined || val === null || val === "") return undefined;
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return val;
}

function normalizeJsonInput(val) {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}

function normalizeAssigneeInput(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [trimmed];
  }
  return val;
}

export const recurrenceRuleSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "monthly"]),
    interval: z.coerce.number().int().min(1).max(365).default(1),
    next_run_at: z.preprocess(
      (v) => (v ? new Date(v).toISOString() : undefined),
      z.string().datetime().optional()
    ),
    end_date: z
      .preprocess(
        (v) => (v ? new Date(v).toISOString() : undefined),
        z.string().datetime().optional()
      )
      .nullable()
      .optional(),
    active: z.boolean().optional().default(true),
  })
  .nullable();

const inlineSubtaskSchema = z.object({
  title: z.string().min(1, "Subtask title is required").max(255),
  is_completed: z.boolean().optional().default(false),
  sort_order: z.coerce.number().int().nonnegative().optional(),
});

export const createTaskSchema = z.object({
  title: z
    .string({ required_error: "Task title is required" })
    .min(3, "Task title must be at least 3 characters")
    .max(100, "Task title cannot exceed 100 characters"),

  description: z.string().optional(),
  notes: z.string().optional(),

  due_date_and_time: z
    .preprocess((val) => (val ? new Date(val) : undefined), z.date().optional())
    .optional(),

  start_date: z
    .preprocess((val) => (val ? new Date(val) : undefined), z.date().optional())
    .optional(),

  end_date: z
    .preprocess((val) => (val ? new Date(val) : undefined), z.date().optional())
    .optional(),

  status: taskStatusEnum.optional().default("Not Started"),
  priority: taskPriorityEnum.optional(),
  timetaken: timeHHMMSS.optional(),

  total_hours: z.coerce
    .number({ invalid_type_error: "total_hours must be a number" })
    .nonnegative()
    .optional()
    .default(0),

  estimated_hours: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().nonnegative().max(10000).optional()
  ),

  tags: z
    .preprocess(
      normalizeStringArrayInput,
      z.array(z.string().trim().min(1).max(50)).max(20).optional()
    )
    .optional(),

  subtasks: z
    .preprocess(normalizeJsonInput, z.array(inlineSubtaskSchema).max(100).optional())
    .optional(),

  depends_on: z
    .preprocess(
      normalizeStringArrayInput,
      z.array(z.string().uuid("Invalid prerequisite task ID")).max(20).optional()
    )
    .optional(),

  recurrence_rule: z
    .preprocess(normalizeJsonInput, recurrenceRuleSchema.optional())
    .optional(),

  project_id: z
    .string({ required_error: "Project ID is required" })
    .uuid("Invalid project ID"),

  assigned_to: z.preprocess(
    normalizeAssigneeInput,
    z
      .array(z.string().uuid("Invalid employee ID"))
      .min(1, "At least one assignee is required")
  ),

  is_active: z.coerce.boolean().optional().default(true),

  created_by: z.string().uuid().optional(),
  created_by_name: z.string().optional(),
  created_by_email: z.string().email().optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().min(3).max(100).optional(),

  description: z.string().optional(),
  notes: z.string().optional(),

  due_date_and_time: z
    .preprocess((val) => (val ? new Date(val) : undefined), z.date().optional())
    .optional(),

  start_date: z
    .preprocess((val) => (val ? new Date(val) : undefined), z.date().optional())
    .optional(),

  end_date: z
    .preprocess((val) => (val ? new Date(val) : undefined), z.date().optional())
    .optional(),

  status: taskStatusEnum.optional(),
  priority: taskPriorityEnum.optional(),
  timetaken: timeHHMMSS.optional(),

  total_hours: z.coerce
    .number({ invalid_type_error: "total_hours must be a number" })
    .nonnegative()
    .optional(),

  estimated_hours: z.preprocess(
    (v) => (v === "" ? null : v),
    z.coerce.number().nonnegative().max(10000).nullable().optional()
  ),

  tags: z
    .preprocess(
      normalizeStringArrayInput,
      z.array(z.string().trim().min(1).max(50)).max(20).optional()
    )
    .optional(),

  recurrence_rule: z
    .preprocess(normalizeJsonInput, recurrenceRuleSchema.optional())
    .optional(),

  project_id: z.string().uuid("Invalid project ID").optional(),

  assigned_to: z
    .preprocess(
      normalizeAssigneeInput,
      z.array(z.string().uuid("Invalid employee ID")).min(1).optional()
    )
    .optional(),

  is_active: z.boolean().optional(),

  updated_by: z.string().uuid().optional(),
  updated_by_name: z.string().optional(),
  updated_by_email: z.string().email().optional(),
});

export const createSubtaskSchema = z.object({
  title: z
    .string({ required_error: "Subtask title is required" })
    .trim()
    .min(1, "Subtask title cannot be empty")
    .max(255, "Subtask title cannot exceed 255 characters"),
  is_completed: z.boolean().optional().default(false),
  sort_order: z.coerce.number().int().nonnegative().optional(),
});

export const updateSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  is_completed: z.boolean().optional(),
  completed: z.boolean().optional(),
  sort_order: z.coerce.number().int().nonnegative().optional(),
});

export const createManualTimingSchema = z
  .object({
    duration_hours: z.coerce
      .number()
      .positive("Duration must be greater than 0")
      .max(240, "Single manual log cannot exceed 240 hours")
      .optional(),
    start_time: z
      .preprocess((v) => (v ? new Date(v) : undefined), z.date().optional())
      .optional(),
    end_time: z
      .preprocess((v) => (v ? new Date(v) : undefined), z.date().optional())
      .optional(),
    notes: z.string().max(1000).optional(),
    employee_id: z.string().uuid("Invalid employee ID").optional(),
  })
  .refine(
    (data) =>
      data.duration_hours !== undefined ||
      (data.start_time !== undefined && data.end_time !== undefined),
    {
      message: "Provide duration_hours or both start_time and end_time",
    }
  );

export const createDependencySchema = z.object({
  depends_on_task_id: z
    .string({ required_error: "depends_on_task_id is required" })
    .uuid("Invalid prerequisite task ID"),
});
