import {
  getMonthPeriod,
  summarizeAttendance,
  computePayslipBreakdown,
} from "../src/tms/payroll/service/payrollCalculator.js";

describe("payrollCalculator", () => {
  test("getMonthPeriod computes start, end, and weekday count accurately", () => {
    const dec2026 = getMonthPeriod(12, 2026);
    expect(dec2026.period_start).toBe("2026-12-01");
    expect(dec2026.period_end).toBe("2026-12-31");
    expect(dec2026.default_working_days).toBe(23);
  });

  test("summarizeAttendance classifies full days, half days, overtime, and LOP", () => {
    const rows = [
      { duration_hours: 9.5 }, // full + 1.5h OT
      { duration_hours: 8.0 }, // full
      { duration_hours: 4.5 }, // half
      { duration_hours: 8.5 }, // full + 0.5h OT
    ];
    const summary = summarizeAttendance(rows, {
      expectedWorkingDays: 5,
      paidLeaveDays: 1,
      applyLop: true,
    });
    expect(summary.present_days).toBe(3);
    expect(summary.half_days).toBe(1);
    expect(summary.worked_hours).toBe(30.5);
    expect(summary.overtime_hours).toBe(2);
    // covered = 3 + 0.5 + 1 = 4.5 -> lop = 0.5
    expect(summary.lop_days).toBe(0.5);
  });

  test("summarizeAttendance waives LOP when applyLop is false", () => {
    const summary = summarizeAttendance([{ duration_hours: 8 }], {
      expectedWorkingDays: 22,
      applyLop: false,
    });
    expect(summary.lop_days).toBe(0);
  });

  test("computePayslipBreakdown calculates Indian monthly earnings, statutory deductions, overtime & net pay", () => {
    const structure = {
      pay_type: "monthly",
      currency: "INR",
      basic_salary: 50000,
      hra: 20000,
      special_allowance: 10000,
      other_allowances_json: [{ label: "Conveyance", amount: 2000 }],
      pf_percent: 12,
      esi_percent: 0,
      professional_tax: 200,
      tds_percent: 10,
      overtime_hourly_rate: 500,
    };

    const attendanceSummary = {
      working_days: 22,
      present_days: 22,
      half_days: 0,
      paid_leave_days: 0,
      lop_days: 0,
      worked_hours: 180,
      overtime_hours: 4,
    };

    const result = computePayslipBreakdown({
      structure,
      attendanceSummary,
      adjustments: {
        bonus_amount: 5000,
        reimbursement_amount: 1000,
        custom_deduction_amount: 500,
        custom_deduction_note: "Salary Advance",
      },
      applyLop: true,
    });

    // Fixed = 50k + 20k + 10k + 2k = 82,000
    // OT = 4 * 500 = 2,000; Bonus = 5,000; Reimb = 1,000 => Gross = 90,000
    expect(result.gross_pay).toBe(90000);
    // PF = 12% of 50,000 = 6,000; PT = 200; TDS = 10% of 90,000 = 9,000; Advance = 500 => 15,700
    expect(result.total_deductions).toBe(15700);
    expect(result.net_pay).toBe(74300);
  });

  test("computePayslipBreakdown applies LOP deduction proportionally when enabled", () => {
    const structure = {
      pay_type: "monthly",
      currency: "INR",
      basic_salary: 40000,
      hra: 0,
      special_allowance: 0,
      pf_percent: 0,
      esi_percent: 0,
      professional_tax: 0,
      tds_percent: 0,
    };

    const result = computePayslipBreakdown({
      structure,
      attendanceSummary: {
        working_days: 20,
        present_days: 18,
        half_days: 0,
        paid_leave_days: 0,
        lop_days: 2,
        worked_hours: 144,
        overtime_hours: 0,
      },
      applyLop: true,
    });

    // 40,000 / 20 * 2 = 4,000 LOP
    expect(result.gross_pay).toBe(40000);
    expect(result.total_deductions).toBe(4000);
    expect(result.net_pay).toBe(36000);
  });
});
