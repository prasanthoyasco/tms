export function round2(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function getMonthPeriod(month, year) {
  const m = Number(month);
  const y = Number(year);
  const startDate = new Date(Date.UTC(y, m - 1, 1));
  const endDate = new Date(Date.UTC(y, m, 0));

  const pad = (n) => String(n).padStart(2, "0");
  const period_start = `${y}-${pad(m)}-01`;
  const period_end = `${y}-${pad(m)}-${pad(endDate.getUTCDate())}`;

  // Count Mon-Fri weekdays in the month as default expected working days
  let weekdays = 0;
  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) weekdays++;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return {
    period_start,
    period_end,
    default_working_days: weekdays,
  };
}

export function summarizeAttendance(
  attendanceRows = [],
  { expectedWorkingDays = 22, paidLeaveDays = 0, applyLop = true } = {}
) {
  let presentDays = 0;
  let halfDays = 0;
  let workedHours = 0;
  let overtimeHours = 0;

  for (const row of attendanceRows) {
    const hours =
      typeof row.duration_hours === "number"
        ? row.duration_hours
        : row.duration_hours != null
        ? Number(row.duration_hours)
        : null;

    if (hours !== null && Number.isFinite(hours) && hours > 0) {
      workedHours += hours;
      if (hours >= 6) {
        presentDays += 1;
      } else if (hours >= 3) {
        halfDays += 1;
      }
      if (hours > 8) {
        overtimeHours += hours - 8;
      }
    } else if (row.sign_in) {
      // Active shift in progress with sign_in recorded
      presentDays += 1;
    }
  }

  const effectiveWorkingDays = Math.max(1, Number(expectedWorkingDays) || 22);
  const safePaidLeave = Math.max(0, Number(paidLeaveDays) || 0);
  const effectiveCoveredDays = presentDays + halfDays * 0.5 + safePaidLeave;
  const lopDays = applyLop
    ? Math.max(0, round2(effectiveWorkingDays - effectiveCoveredDays))
    : 0;

  return {
    working_days: effectiveWorkingDays,
    present_days: round2(presentDays),
    half_days: halfDays,
    paid_leave_days: round2(safePaidLeave),
    lop_days: lopDays,
    worked_hours: round2(workedHours),
    overtime_hours: round2(overtimeHours),
  };
}

export function computePayslipBreakdown({
  structure,
  attendanceSummary,
  adjustments = {},
  applyLop = true,
}) {
  const payType = structure.pay_type || "monthly";
  const currency = structure.currency || "INR";

  const basic = Math.max(0, Number(structure.basic_salary) || 0);
  const hra = Math.max(0, Number(structure.hra) || 0);
  const specialAllowance = Math.max(0, Number(structure.special_allowance) || 0);
  const otherAllowances = Array.isArray(structure.other_allowances_json)
    ? structure.other_allowances_json
        .filter((a) => a && a.label && Number(a.amount) > 0)
        .map((a) => ({ label: String(a.label).trim(), amount: round2(Number(a.amount)) }))
    : [];

  const pfPercent = Math.max(0, Number(structure.pf_percent) || 0);
  const esiPercent = Math.max(0, Number(structure.esi_percent) || 0);
  const professionalTax = Math.max(0, Number(structure.professional_tax) || 0);
  const tdsPercent = Math.max(0, Number(structure.tds_percent) || 0);

  const bonusAmount = Math.max(0, round2(adjustments.bonus_amount ?? 0));
  const reimbursementAmount = Math.max(0, round2(adjustments.reimbursement_amount ?? 0));
  const customDeductionAmount = Math.max(
    0,
    round2(adjustments.custom_deduction_amount ?? 0)
  );
  const customDeductionNote = adjustments.custom_deduction_note
    ? String(adjustments.custom_deduction_note).trim()
    : "";

  const workingDays = Math.max(1, Number(attendanceSummary.working_days) || 22);
  const workedHours = Math.max(0, Number(attendanceSummary.worked_hours) || 0);
  const overtimeHours = Math.max(0, Number(attendanceSummary.overtime_hours) || 0);
  const lopDays = applyLop ? Math.max(0, Number(attendanceSummary.lop_days) || 0) : 0;

  const earnings = [];
  const deductions = [];

  let fixedMonthlyTotal = 0;

  if (payType === "hourly") {
    const regularHours = Math.max(0, round2(workedHours - overtimeHours));
    const regularPay = round2(regularHours * basic);
    earnings.push({
      label: `Regular Hours (${regularHours}h × ${basic})`,
      amount: regularPay,
    });
    fixedMonthlyTotal = regularPay;
  } else {
    earnings.push({ label: "Basic Salary", amount: round2(basic) });
    if (hra > 0) earnings.push({ label: "House Rent Allowance (HRA)", amount: round2(hra) });
    if (specialAllowance > 0) {
      earnings.push({ label: "Special Allowance", amount: round2(specialAllowance) });
    }
    for (const item of otherAllowances) {
      earnings.push(item);
    }
    fixedMonthlyTotal = round2(
      basic +
        hra +
        specialAllowance +
        otherAllowances.reduce((sum, item) => sum + item.amount, 0)
    );
  }

  // Overtime pay
  const explicitOtRate =
    structure.overtime_hourly_rate != null && Number(structure.overtime_hourly_rate) > 0
      ? Number(structure.overtime_hourly_rate)
      : null;
  const derivedOtRate =
    payType === "hourly"
      ? round2(basic * 1.5)
      : round2((basic / (workingDays * 8)) * 1.5);
  const otRate = explicitOtRate ?? derivedOtRate;

  if (overtimeHours > 0 && otRate > 0) {
    earnings.push({
      label: `Overtime (${round2(overtimeHours)}h)`,
      amount: round2(overtimeHours * otRate),
    });
  }

  if (bonusAmount > 0) {
    earnings.push({ label: "Performance Bonus", amount: bonusAmount });
  }
  if (reimbursementAmount > 0) {
    earnings.push({ label: "Reimbursements", amount: reimbursementAmount });
  }

  const grossPay = round2(earnings.reduce((sum, e) => sum + e.amount, 0));

  // LOP Deduction (monthly pay type only)
  let lopDeduction = 0;
  if (payType === "monthly" && applyLop && lopDays > 0 && fixedMonthlyTotal > 0) {
    const perDaySalary = fixedMonthlyTotal / workingDays;
    lopDeduction = round2(Math.min(fixedMonthlyTotal, perDaySalary * lopDays));
    if (lopDeduction > 0) {
      deductions.push({
        label: `Loss of Pay (${lopDays} ${lopDays === 1 ? "day" : "days"})`,
        amount: lopDeduction,
      });
    }
  }

  // Statutory & Tax deductions
  if (pfPercent > 0 && basic > 0) {
    const pfBase = payType === "hourly" ? fixedMonthlyTotal : basic;
    const pfAmount = round2((pfBase * pfPercent) / 100);
    if (pfAmount > 0) {
      deductions.push({ label: `Provident Fund (${pfPercent}%)`, amount: pfAmount });
    }
  }

  const taxableGross = Math.max(0, round2(grossPay - lopDeduction));

  if (esiPercent > 0 && taxableGross > 0) {
    const esiAmount = round2((taxableGross * esiPercent) / 100);
    if (esiAmount > 0) {
      deductions.push({ label: `ESI (${esiPercent}%)`, amount: esiAmount });
    }
  }

  if (professionalTax > 0 && taxableGross > 0) {
    deductions.push({ label: "Professional Tax", amount: round2(professionalTax) });
  }

  if (tdsPercent > 0 && taxableGross > 0) {
    const tdsAmount = round2((taxableGross * tdsPercent) / 100);
    if (tdsAmount > 0) {
      deductions.push({ label: `TDS / Income Tax (${tdsPercent}%)`, amount: tdsAmount });
    }
  }

  if (customDeductionAmount > 0) {
    deductions.push({
      label: customDeductionNote || "Other Deduction",
      amount: customDeductionAmount,
    });
  }

  const totalDeductions = round2(deductions.reduce((sum, d) => sum + d.amount, 0));
  const netPay = Math.max(0, round2(grossPay - totalDeductions));

  return {
    currency,
    earnings_json: earnings,
    deductions_json: deductions,
    gross_pay: grossPay,
    total_deductions: totalDeductions,
    net_pay: netPay,
    bonus_amount: bonusAmount,
    reimbursement_amount: reimbursementAmount,
    custom_deduction_amount: customDeductionAmount,
    custom_deduction_note: customDeductionNote || null,
  };
}
