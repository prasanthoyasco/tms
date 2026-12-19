import apiClient from "../../lib/apiClient";

export interface AllowanceItem {
  label: string;
  amount: number;
}

export interface SalaryStructureRecord {
  id: string;
  employee_id: string;
  pay_type: "monthly" | "hourly";
  currency: string;
  basic_salary: number | string;
  hra: number | string;
  special_allowance: number | string;
  other_allowances_json?: AllowanceItem[];
  pf_percent: number;
  esi_percent: number;
  professional_tax: number | string;
  tds_percent: number;
  overtime_hourly_rate?: number | string | null;
  bank_name?: string | null;
  bank_account_last4?: string | null;
  ifsc_code?: string | null;
  pan_number?: string | null;
  effective_from?: string | null;
  is_active: boolean;
}

export interface EmployeeStructureRow {
  employee: {
    id: string;
    name: string;
    email: string;
    position?: string | null;
    department?: string | null;
    hire_date?: string | null;
  };
  structure: SalaryStructureRecord | null;
  monthly_gross_preview: number;
  monthly_net_preview: number;
}

export interface PayslipLineItem {
  label: string;
  amount: number;
}

export interface PayslipRecord {
  id: string;
  payslip_number: string;
  payroll_run_id: string;
  employee_id: string;
  salary_structure_id?: string | null;
  currency: string;
  working_days: number;
  present_days: number;
  half_days: number;
  paid_leave_days: number;
  lop_days: number;
  worked_hours: number;
  overtime_hours: number;
  bonus_amount: number | string;
  reimbursement_amount: number | string;
  custom_deduction_amount: number | string;
  custom_deduction_note?: string | null;
  earnings_json: PayslipLineItem[];
  deductions_json: PayslipLineItem[];
  gross_pay: number | string;
  total_deductions: number | string;
  net_pay: number | string;
  payment_status: "Pending" | "Paid" | "On Hold";
  payment_reference?: string | null;
  paid_at?: string | null;
  remarks?: string | null;
  employee?: {
    id: string;
    name: string;
    email: string;
    position?: string | null;
    department?: string | null;
    hire_date?: string | null;
  };
  salaryStructure?: {
    bank_name?: string | null;
    bank_account_last4?: string | null;
    ifsc_code?: string | null;
    pan_number?: string | null;
  } | null;
  payrollRun?: PayrollRunRecord;
}

export interface PayrollRunRecord {
  id: string;
  month: number;
  year: number;
  period_start: string;
  period_end: string;
  expected_working_days: number;
  apply_lop: boolean;
  currency: string;
  status: "Draft" | "Reviewed" | "Approved" | "Paid" | "Cancelled";
  employee_count: number;
  total_gross: number | string;
  total_deductions: number | string;
  total_net: number | string;
  notes?: string | null;
  generated_by_name?: string | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  paid_at?: string | null;
  payslips?: PayslipRecord[];
}

export interface MyPayslipsResponse {
  employee: {
    id: string;
    name: string;
    email: string;
    position?: string | null;
    department?: string | null;
  } | null;
  salaryStructure: SalaryStructureRecord | null;
  ytd: {
    gross: number;
    deductions: number;
    net: number;
    count: number;
    currency: string;
  };
  payslips: PayslipRecord[];
}

export function formatMoney(amount: number | string | null | undefined, currency = "INR"): string {
  const num = Number(amount) || 0;
  const locale = currency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "INR" ? 0 : 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toLocaleString()}`;
  }
}

export function formatMonthYear(month: number, year: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export const listSalaryStructuresApi = async (): Promise<EmployeeStructureRow[]> => {
  const res = await apiClient.get("/tms/payroll/structures");
  return res.data?.data ?? [];
};

export const upsertSalaryStructureApi = async (
  employeeId: string,
  payload: Partial<SalaryStructureRecord>
): Promise<SalaryStructureRecord> => {
  const res = await apiClient.put(`/tms/payroll/structures/${employeeId}`, payload);
  return res.data?.data;
};

export const listPayrollRunsApi = async (): Promise<PayrollRunRecord[]> => {
  const res = await apiClient.get("/tms/payroll/runs");
  return res.data?.data ?? [];
};

export const generatePayrollRunApi = async (payload: {
  month: number;
  year: number;
  expected_working_days?: number;
  apply_lop: boolean;
  notes?: string;
}): Promise<PayrollRunRecord> => {
  const res = await apiClient.post("/tms/payroll/runs/generate", payload);
  return res.data?.data;
};

export const getPayrollRunByIdApi = async (runId: string): Promise<PayrollRunRecord> => {
  const res = await apiClient.get(`/tms/payroll/runs/${runId}`);
  return res.data?.data;
};

export const recalculatePayrollRunApi = async (runId: string): Promise<PayrollRunRecord> => {
  const res = await apiClient.post(`/tms/payroll/runs/${runId}/recalculate`);
  return res.data?.data;
};

export const approvePayrollRunApi = async (runId: string): Promise<PayrollRunRecord> => {
  const res = await apiClient.patch(`/tms/payroll/runs/${runId}/approve`);
  return res.data?.data;
};

export const markPayrollRunPaidApi = async (
  runId: string,
  payment_reference?: string
): Promise<PayrollRunRecord> => {
  const res = await apiClient.patch(`/tms/payroll/runs/${runId}/mark-paid`, {
    payment_reference: payment_reference || undefined,
  });
  return res.data?.data;
};

export const deleteDraftPayrollRunApi = async (runId: string): Promise<void> => {
  await apiClient.delete(`/tms/payroll/runs/${runId}`);
};

export const updatePayslipAdjustmentsApi = async (
  payslipId: string,
  payload: {
    paid_leave_days?: number;
    bonus_amount?: number;
    reimbursement_amount?: number;
    custom_deduction_amount?: number;
    custom_deduction_note?: string;
    payment_status?: "Pending" | "Paid" | "On Hold";
    remarks?: string;
  }
): Promise<PayrollRunRecord> => {
  const res = await apiClient.patch(
    `/tms/payroll/payslips/${payslipId}/adjustments`,
    payload
  );
  return res.data?.data;
};

export const getMyPayslipsApi = async (): Promise<MyPayslipsResponse> => {
  const res = await apiClient.get("/tms/payroll/payslips/me");
  return res.data?.data;
};

export const downloadPayrollExportApi = async (
  runId: string,
  format: "csv" | "xlsx",
  label?: string
): Promise<void> => {
  const res = await apiClient.get(`/tms/payroll/runs/${runId}/export`, {
    params: { format },
    responseType: "blob",
  });
  const blob = new Blob([res.data], {
    type:
      format === "csv"
        ? "text/csv;charset=utf-8;"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${label || "payroll-register"}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};
