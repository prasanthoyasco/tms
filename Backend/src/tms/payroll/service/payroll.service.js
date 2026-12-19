import { Op } from "sequelize";
import * as XLSX from "xlsx";
import { sequelize } from "../../../db/index.js";
import Employee from "../../employee/models/employee.model.js";
import Attendance from "../../employee/models/attendance.model.js";
import User from "../../../user/models/user.model.js";
import Notification from "../../notification/models/notification.model.js";
import activityLogService from "../../activity/activityLog.service.js";
import { SalaryStructure, PayrollRun, Payslip } from "../models/index.js";
import {
  getMonthPeriod,
  summarizeAttendance,
  computePayslipBreakdown,
  round2,
} from "./payrollCalculator.js";

function formatPayslipNumber(year, month, seq) {
  return `PAY-${year}-${String(month).padStart(2, "0")}-${String(seq).padStart(3, "0")}`;
}

function getMonthName(month, year) {
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

async function recomputeRunTotals(runId, transaction) {
  const slips = await Payslip.findAll({
    where: { payroll_run_id: runId },
    transaction,
  });

  const totals = slips.reduce(
    (acc, s) => {
      acc.gross += Number(s.gross_pay) || 0;
      acc.deductions += Number(s.total_deductions) || 0;
      acc.net += Number(s.net_pay) || 0;
      return acc;
    },
    { gross: 0, deductions: 0, net: 0 }
  );

  await PayrollRun.update(
    {
      employee_count: slips.length,
      total_gross: round2(totals.gross),
      total_deductions: round2(totals.deductions),
      total_net: round2(totals.net),
    },
    { where: { id: runId }, transaction }
  );
}

const payrollService = {
  async listSalaryStructures() {
    const employees = await Employee.findAll({
      where: { is_active: true },
      include: [
        {
          model: SalaryStructure,
          as: "salaryStructure",
          required: false,
        },
      ],
      order: [["name", "ASC"]],
    });

    return employees.map((emp) => {
      const plain = emp.get({ plain: true });
      const s = plain.salaryStructure;
      let monthlyGrossPreview = 0;
      let monthlyNetPreview = 0;

      if (s) {
        const preview = computePayslipBreakdown({
          structure: s,
          attendanceSummary: {
            working_days: 22,
            present_days: 22,
            half_days: 0,
            paid_leave_days: 0,
            lop_days: 0,
            worked_hours: 176,
            overtime_hours: 0,
          },
          applyLop: false,
        });
        monthlyGrossPreview = preview.gross_pay;
        monthlyNetPreview = preview.net_pay;
      }

      return {
        employee: {
          id: plain.id,
          name: plain.name,
          email: plain.email,
          position: plain.position,
          department: plain.department,
          hire_date: plain.hire_date,
        },
        structure: s || null,
        monthly_gross_preview: monthlyGrossPreview,
        monthly_net_preview: monthlyNetPreview,
      };
    });
  },

  async upsertSalaryStructure(employeeId, payload, actor) {
    const employee = await Employee.findByPk(employeeId);
    if (!employee) {
      throw new Error("Employee not found");
    }

    const normalizedOt =
      payload.overtime_hourly_rate === "" || payload.overtime_hourly_rate === undefined
        ? null
        : payload.overtime_hourly_rate;

    const existing = await SalaryStructure.findOne({
      where: { employee_id: employeeId },
    });

    let record;
    if (existing) {
      await existing.update({
        ...payload,
        overtime_hourly_rate: normalizedOt,
        updated_by: actor?.id || null,
      });
      record = existing;
    } else {
      record = await SalaryStructure.create({
        ...payload,
        employee_id: employeeId,
        overtime_hourly_rate: normalizedOt,
        created_by: actor?.id || null,
        updated_by: actor?.id || null,
      });
    }

    await activityLogService.record({
      entity_type: "payroll_structure",
      entity_id: record.id,
      action: existing ? "SALARY_STRUCTURE_UPDATED" : "SALARY_STRUCTURE_CREATED",
      actor_id: actor?.id,
      actor_name: actor?.username,
      changes_json: {
        employee_id: employeeId,
        employee_name: employee.name,
        basic_salary: payload.basic_salary,
        currency: payload.currency,
      },
    });

    return record;
  },

  async listPayrollRuns() {
    const runs = await PayrollRun.findAll({
      order: [
        ["year", "DESC"],
        ["month", "DESC"],
        ["createdAt", "DESC"],
      ],
    });
    return runs;
  },

  async generatePayrollRun(
    { month, year, expected_working_days, apply_lop = true, notes },
    actor
  ) {
    const existingActive = await PayrollRun.findOne({
      where: {
        month,
        year,
        status: { [Op.ne]: "Cancelled" },
      },
    });
    if (existingActive) {
      throw new Error(
        `A payroll run for ${getMonthName(month, year)} already exists (${existingActive.status}). Open it to review or recalculate.`
      );
    }

    const { period_start, period_end, default_working_days } = getMonthPeriod(
      month,
      year
    );
    const workingDays = expected_working_days || default_working_days;

    const structures = await SalaryStructure.findAll({
      where: { is_active: true },
      include: [
        {
          model: Employee,
          as: "employee",
          where: { is_active: true },
          required: true,
        },
      ],
      order: [[{ model: Employee, as: "employee" }, "name", "ASC"]],
    });

    if (structures.length === 0) {
      throw new Error(
        "No active employee salary structures configured yet. Configure at least one employee salary first."
      );
    }

    const employeeIds = structures.map((s) => s.employee_id);
    const attendanceRows = await Attendance.findAll({
      where: {
        employee_id: { [Op.in]: employeeIds },
        date: { [Op.between]: [period_start, period_end] },
      },
    });

    const attendanceByEmp = new Map();
    for (const row of attendanceRows) {
      const arr = attendanceByEmp.get(row.employee_id) || [];
      arr.push(row);
      attendanceByEmp.set(row.employee_id, arr);
    }

    const transaction = await sequelize.transaction();
    try {
      const run = await PayrollRun.create(
        {
          month,
          year,
          period_start,
          period_end,
          expected_working_days: workingDays,
          apply_lop,
          currency: structures[0]?.currency || "INR",
          status: "Draft",
          notes: notes || null,
          generated_by: actor?.id || null,
          generated_by_name: actor?.username || null,
        },
        { transaction }
      );

      let seq = 1;
      for (const structure of structures) {
        const plainStruct = structure.get({ plain: true });
        const empAttendance = attendanceByEmp.get(structure.employee_id) || [];
        const attSummary = summarizeAttendance(empAttendance, {
          expectedWorkingDays: workingDays,
          paidLeaveDays: 0,
          applyLop: apply_lop,
        });

        const breakdown = computePayslipBreakdown({
          structure: plainStruct,
          attendanceSummary: attSummary,
          adjustments: {},
          applyLop: apply_lop,
        });

        await Payslip.create(
          {
            payslip_number: formatPayslipNumber(year, month, seq++),
            payroll_run_id: run.id,
            employee_id: structure.employee_id,
            salary_structure_id: structure.id,
            ...attSummary,
            ...breakdown,
            payment_status: "Pending",
          },
          { transaction }
        );
      }

      await recomputeRunTotals(run.id, transaction);
      await transaction.commit();

      await activityLogService.record({
        entity_type: "payroll_run",
        entity_id: run.id,
        action: "PAYROLL_RUN_GENERATED",
        actor_id: actor?.id,
        actor_name: actor?.username,
        changes_json: { month, year, workingDays, apply_lop, count: structures.length },
      });

      return this.getPayrollRunById(run.id);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  async getPayrollRunById(runId) {
    const run = await PayrollRun.findByPk(runId, {
      include: [
        {
          model: Payslip,
          as: "payslips",
          include: [
            {
              model: Employee,
              as: "employee",
              attributes: ["id", "name", "email", "position", "department"],
            },
            {
              model: SalaryStructure,
              as: "salaryStructure",
              attributes: [
                "id",
                "pay_type",
                "currency",
                "bank_name",
                "bank_account_last4",
                "ifsc_code",
                "pan_number",
              ],
            },
          ],
        },
      ],
      order: [[{ model: Payslip, as: "payslips" }, "payslip_number", "ASC"]],
    });

    if (!run) {
      throw new Error("Payroll run not found");
    }
    return run;
  },

  async recalculatePayrollRun(runId, actor) {
    const run = await PayrollRun.findByPk(runId);
    if (!run) throw new Error("Payroll run not found");
    if (run.status === "Approved" || run.status === "Paid") {
      throw new Error("Cannot recalculate an Approved or Paid payroll run.");
    }

    const slips = await Payslip.findAll({
      where: { payroll_run_id: run.id },
      include: [{ model: SalaryStructure, as: "salaryStructure" }],
    });

    const employeeIds = slips.map((s) => s.employee_id);
    const attendanceRows = await Attendance.findAll({
      where: {
        employee_id: { [Op.in]: employeeIds },
        date: { [Op.between]: [run.period_start, run.period_end] },
      },
    });
    const attendanceByEmp = new Map();
    for (const row of attendanceRows) {
      const arr = attendanceByEmp.get(row.employee_id) || [];
      arr.push(row);
      attendanceByEmp.set(row.employee_id, arr);
    }

    const transaction = await sequelize.transaction();
    try {
      for (const slip of slips) {
        const structure =
          slip.salaryStructure ||
          (await SalaryStructure.findOne({
            where: { employee_id: slip.employee_id },
            transaction,
          }));
        if (!structure) continue;

        const attSummary = summarizeAttendance(
          attendanceByEmp.get(slip.employee_id) || [],
          {
            expectedWorkingDays: run.expected_working_days,
            paidLeaveDays: Number(slip.paid_leave_days) || 0,
            applyLop: run.apply_lop,
          }
        );

        const breakdown = computePayslipBreakdown({
          structure: structure.get({ plain: true }),
          attendanceSummary: attSummary,
          adjustments: {
            bonus_amount: slip.bonus_amount,
            reimbursement_amount: slip.reimbursement_amount,
            custom_deduction_amount: slip.custom_deduction_amount,
            custom_deduction_note: slip.custom_deduction_note,
          },
          applyLop: run.apply_lop,
        });

        await slip.update(
          {
            salary_structure_id: structure.id,
            ...attSummary,
            ...breakdown,
          },
          { transaction }
        );
      }

      await recomputeRunTotals(run.id, transaction);
      await transaction.commit();

      await activityLogService.record({
        entity_type: "payroll_run",
        entity_id: run.id,
        action: "PAYROLL_RUN_RECALCULATED",
        actor_id: actor?.id,
        actor_name: actor?.username,
      });

      return this.getPayrollRunById(run.id);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  async updatePayslipAdjustments(payslipId, adjustments, actor) {
    const slip = await Payslip.findByPk(payslipId, {
      include: [
        { model: PayrollRun, as: "payrollRun" },
        { model: SalaryStructure, as: "salaryStructure" },
      ],
    });
    if (!slip) throw new Error("Payslip not found");
    if (slip.payrollRun.status === "Approved" || slip.payrollRun.status === "Paid") {
      throw new Error("Cannot edit payslips after payroll run is Approved or Paid.");
    }

    const structure =
      slip.salaryStructure ||
      (await SalaryStructure.findOne({ where: { employee_id: slip.employee_id } }));
    if (!structure) throw new Error("Salary structure not found for employee");

    const paidLeaveDays =
      adjustments.paid_leave_days !== undefined
        ? Number(adjustments.paid_leave_days)
        : Number(slip.paid_leave_days) || 0;

    const effectiveCovered =
      Number(slip.present_days) + Number(slip.half_days) * 0.5 + paidLeaveDays;
    const lopDays = slip.payrollRun.apply_lop
      ? Math.max(0, round2(Number(slip.working_days) - effectiveCovered))
      : 0;

    const breakdown = computePayslipBreakdown({
      structure: structure.get({ plain: true }),
      attendanceSummary: {
        working_days: slip.working_days,
        present_days: slip.present_days,
        half_days: slip.half_days,
        paid_leave_days: paidLeaveDays,
        lop_days: lopDays,
        worked_hours: slip.worked_hours,
        overtime_hours: slip.overtime_hours,
      },
      adjustments: {
        bonus_amount:
          adjustments.bonus_amount !== undefined
            ? adjustments.bonus_amount
            : slip.bonus_amount,
        reimbursement_amount:
          adjustments.reimbursement_amount !== undefined
            ? adjustments.reimbursement_amount
            : slip.reimbursement_amount,
        custom_deduction_amount:
          adjustments.custom_deduction_amount !== undefined
            ? adjustments.custom_deduction_amount
            : slip.custom_deduction_amount,
        custom_deduction_note:
          adjustments.custom_deduction_note !== undefined
            ? adjustments.custom_deduction_note
            : slip.custom_deduction_note,
      },
      applyLop: slip.payrollRun.apply_lop,
    });

    const transaction = await sequelize.transaction();
    try {
      await slip.update(
        {
          paid_leave_days: paidLeaveDays,
          lop_days: lopDays,
          ...breakdown,
          ...(adjustments.payment_status
            ? { payment_status: adjustments.payment_status }
            : {}),
          ...(adjustments.remarks !== undefined
            ? { remarks: adjustments.remarks }
            : {}),
        },
        { transaction }
      );

      await recomputeRunTotals(slip.payroll_run_id, transaction);
      await transaction.commit();

      await activityLogService.record({
        entity_type: "payslip",
        entity_id: slip.id,
        action: "PAYSLIP_ADJUSTED",
        actor_id: actor?.id,
        actor_name: actor?.username,
        changes_json: adjustments,
      });

      return this.getPayrollRunById(slip.payroll_run_id);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  async approvePayrollRun(runId, actor) {
    const run = await PayrollRun.findByPk(runId);
    if (!run) throw new Error("Payroll run not found");
    if (run.status === "Paid") throw new Error("Payroll run is already Paid.");
    if (run.status === "Approved") return this.getPayrollRunById(run.id);

    await run.update({
      status: "Approved",
      approved_by: actor?.id || null,
      approved_by_name: actor?.username || null,
      approved_at: new Date(),
    });

    await activityLogService.record({
      entity_type: "payroll_run",
      entity_id: run.id,
      action: "PAYROLL_RUN_APPROVED",
      actor_id: actor?.id,
      actor_name: actor?.username,
      changes_json: { month: run.month, year: run.year, total_net: run.total_net },
    });

    return this.getPayrollRunById(run.id);
  },

  async markPayrollRunPaid(runId, { payment_reference }, actor) {
    const run = await PayrollRun.findByPk(runId, {
      include: [
        {
          model: Payslip,
          as: "payslips",
          include: [{ model: Employee, as: "employee" }],
        },
      ],
    });
    if (!run) throw new Error("Payroll run not found");
    if (run.status === "Draft") {
      throw new Error("Please approve the payroll run before marking it as Paid.");
    }

    const paidAt = new Date();
    const transaction = await sequelize.transaction();
    try {
      await run.update(
        {
          status: "Paid",
          paid_at: paidAt,
        },
        { transaction }
      );

      await Payslip.update(
        {
          payment_status: "Paid",
          paid_at: paidAt,
          ...(payment_reference ? { payment_reference } : {}),
        },
        {
          where: {
            payroll_run_id: run.id,
            payment_status: "Pending",
          },
          transaction,
        }
      );

      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }

    // Notify employees that their monthly payslip is ready
    const label = getMonthName(run.month, run.year);
    for (const slip of run.payslips || []) {
      const empEmail = slip.employee?.email;
      if (!empEmail) continue;
      const user = await User.findOne({ where: { email: empEmail } });
      if (!user) continue;
      await Notification.create({
        user_id: user.id,
        user_email: user.email,
        type: "DAILY_DIGEST",
        title: `Payslip Ready — ${label}`,
        message: `Your salary for ${label} (${slip.currency} ${Number(
          slip.net_pay
        ).toLocaleString()}) has been marked as Paid. View or download your payslip anytime under My Payslips.`,
        is_read: false,
        is_sent: true,
        sent_at: paidAt,
        is_active: true,
      }).catch(() => {});
    }

    await activityLogService.record({
      entity_type: "payroll_run",
      entity_id: run.id,
      action: "PAYROLL_RUN_PAID",
      actor_id: actor?.id,
      actor_name: actor?.username,
      changes_json: { payment_reference, total_net: run.total_net },
    });

    return this.getPayrollRunById(run.id);
  },

  async deleteDraftPayrollRun(runId, actor) {
    const run = await PayrollRun.findByPk(runId);
    if (!run) throw new Error("Payroll run not found");
    if (run.status !== "Draft") {
      throw new Error("Only Draft payroll runs can be deleted.");
    }
    await run.destroy();
    await activityLogService.record({
      entity_type: "payroll_run",
      entity_id: runId,
      action: "PAYROLL_RUN_DELETED",
      actor_id: actor?.id,
      actor_name: actor?.username,
    });
    return { deleted: true };
  },

  async getMyPayslips(user) {
    const employee = await Employee.findOne({ where: { email: user.email } });
    if (!employee) {
      return {
        employee: null,
        salaryStructure: null,
        ytd: { gross: 0, deductions: 0, net: 0, count: 0, currency: "INR" },
        payslips: [],
      };
    }

    const structure = await SalaryStructure.findOne({
      where: { employee_id: employee.id, is_active: true },
    });

    const payslips = await Payslip.findAll({
      where: { employee_id: employee.id },
      include: [
        {
          model: PayrollRun,
          as: "payrollRun",
          where: { status: { [Op.in]: ["Approved", "Paid"] } },
          required: true,
        },
        {
          model: Employee,
          as: "employee",
          attributes: ["id", "name", "email", "position", "department", "hire_date"],
        },
        {
          model: SalaryStructure,
          as: "salaryStructure",
          attributes: ["bank_name", "bank_account_last4", "ifsc_code", "pan_number"],
        },
      ],
      order: [
        [{ model: PayrollRun, as: "payrollRun" }, "year", "DESC"],
        [{ model: PayrollRun, as: "payrollRun" }, "month", "DESC"],
      ],
    });

    const currentYear = new Date().getFullYear();
    const ytd = payslips.reduce(
      (acc, slip) => {
        if (slip.payrollRun?.year === currentYear) {
          acc.gross += Number(slip.gross_pay) || 0;
          acc.deductions += Number(slip.total_deductions) || 0;
          acc.net += Number(slip.net_pay) || 0;
          acc.count += 1;
        }
        return acc;
      },
      {
        gross: 0,
        deductions: 0,
        net: 0,
        count: 0,
        currency: structure?.currency || payslips[0]?.currency || "INR",
      }
    );

    return {
      employee: employee.get({ plain: true }),
      salaryStructure: structure ? structure.get({ plain: true }) : null,
      ytd: {
        ...ytd,
        gross: round2(ytd.gross),
        deductions: round2(ytd.deductions),
        net: round2(ytd.net),
      },
      payslips,
    };
  },

  async getPayslipById(payslipId, user) {
    const slip = await Payslip.findByPk(payslipId, {
      include: [
        { model: PayrollRun, as: "payrollRun" },
        {
          model: Employee,
          as: "employee",
          attributes: ["id", "name", "email", "position", "department", "hire_date"],
        },
        {
          model: SalaryStructure,
          as: "salaryStructure",
          attributes: ["bank_name", "bank_account_last4", "ifsc_code", "pan_number"],
        },
      ],
    });

    if (!slip) throw new Error("Payslip not found");

    const isAdmin = user.role === "Super Admin" || user.role === "Admin";
    if (!isAdmin) {
      if (slip.employee?.email !== user.email) {
        const err = new Error("Forbidden: You can only view your own payslips");
        err.statusCode = 403;
        throw err;
      }
      if (!["Approved", "Paid"].includes(slip.payrollRun?.status)) {
        const err = new Error("Payslip is not yet finalized");
        err.statusCode = 403;
        throw err;
      }
    }

    return slip;
  },

  async exportPayrollRun(runId, format = "xlsx") {
    const run = await this.getPayrollRunById(runId);
    const plain = run.get({ plain: true });
    const rows = (plain.payslips || []).map((s) => ({
      "Payslip #": s.payslip_number,
      "Employee Name": s.employee?.name || "",
      Email: s.employee?.email || "",
      Department: s.employee?.department || "",
      Position: s.employee?.position || "",
      "Working Days": s.working_days,
      "Present Days": s.present_days,
      "Half Days": s.half_days,
      "Paid Leaves": s.paid_leave_days,
      "LOP Days": s.lop_days,
      "Worked Hours": s.worked_hours,
      "Overtime Hours": s.overtime_hours,
      Currency: s.currency,
      "Gross Pay": Number(s.gross_pay),
      "Total Deductions": Number(s.total_deductions),
      "Net Pay": Number(s.net_pay),
      "Payment Status": s.payment_status,
      "Bank Name": s.salaryStructure?.bank_name || "",
      "Account (Last 4)": s.salaryStructure?.bank_account_last4 || "",
      IFSC: s.salaryStructure?.ifsc_code || "",
      "Payment Reference": s.payment_reference || "",
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Payroll Register");

    const fileBase = `payroll-${plain.year}-${String(plain.month).padStart(2, "0")}`;
    if (format === "csv") {
      const csv = XLSX.utils.sheet_to_csv(ws);
      return {
        buffer: Buffer.from(csv, "utf8"),
        contentType: "text/csv; charset=utf-8",
        filename: `${fileBase}.csv`,
      };
    }

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    return {
      buffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      filename: `${fileBase}.xlsx`,
    };
  },
};

export default payrollService;
