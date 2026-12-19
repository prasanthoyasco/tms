import { z } from "zod";

const allowanceItemSchema = z.object({
  label: z.string().trim().min(1).max(80),
  amount: z.coerce.number().min(0),
});

export const upsertSalaryStructureSchema = z.object({
  pay_type: z.enum(["monthly", "hourly"]).default("monthly"),
  currency: z.enum(["INR", "USD", "EUR", "AED", "GBP"]).default("INR"),
  basic_salary: z.coerce.number().min(0),
  hra: z.coerce.number().min(0).default(0),
  special_allowance: z.coerce.number().min(0).default(0),
  other_allowances_json: z.array(allowanceItemSchema).optional().default([]),
  pf_percent: z.coerce.number().min(0).max(50).default(12),
  esi_percent: z.coerce.number().min(0).max(20).default(0.75),
  professional_tax: z.coerce.number().min(0).default(200),
  tds_percent: z.coerce.number().min(0).max(50).default(0),
  overtime_hourly_rate: z.union([z.coerce.number().min(0), z.null(), z.literal("")]).optional(),
  bank_name: z.string().trim().max(100).optional().nullable(),
  bank_account_last4: z.string().trim().max(4).optional().nullable(),
  ifsc_code: z.string().trim().max(20).optional().nullable(),
  pan_number: z.string().trim().max(20).optional().nullable(),
  effective_from: z.string().optional().nullable(),
});

export const generatePayrollRunSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  expected_working_days: z.coerce.number().int().min(1).max(31).optional(),
  apply_lop: z.boolean().default(true),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const updatePayslipAdjustmentsSchema = z.object({
  paid_leave_days: z.coerce.number().min(0).max(31).optional(),
  bonus_amount: z.coerce.number().min(0).optional(),
  reimbursement_amount: z.coerce.number().min(0).optional(),
  custom_deduction_amount: z.coerce.number().min(0).optional(),
  custom_deduction_note: z.string().trim().max(255).optional().nullable(),
  payment_status: z.enum(["Pending", "Paid", "On Hold"]).optional(),
  remarks: z.string().trim().max(500).optional().nullable(),
});

export const markPaidSchema = z.object({
  payment_reference: z.string().trim().max(100).optional().nullable(),
});
