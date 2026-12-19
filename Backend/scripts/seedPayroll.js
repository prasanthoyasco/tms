import { sequelize } from "../src/db/index.js";
import User from "../src/user/models/user.model.js";
import Employee from "../src/tms/employee/models/employee.model.js";
import { PayrollRun, Payslip } from "../src/tms/payroll/models/index.js";
import payrollService from "../src/tms/payroll/service/payroll.service.js";

const SALARY_PROFILES = [
  {
    email: "aarav.mehta@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 75000,
    hra: 30000,
    special_allowance: 35000,
    other_allowances_json: [{ label: "Conveyance Allowance", amount: 5000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 10,
    overtime_hourly_rate: 950,
    bank_name: "HDFC Bank",
    bank_account_last4: "4821",
    ifsc_code: "HDFC0001204",
    pan_number: "ABCPM4821K",
  },
  {
    email: "priya.nair@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 68000,
    hra: 27200,
    special_allowance: 30800,
    other_allowances_json: [{ label: "Wellness Allowance", amount: 4000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 10,
    overtime_hourly_rate: 850,
    bank_name: "ICICI Bank",
    bank_account_last4: "9104",
    ifsc_code: "ICIC0000412",
    pan_number: "ADKPN9104R",
  },
  {
    email: "rohan.kulkarni@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 60000,
    hra: 24000,
    special_allowance: 28000,
    other_allowances_json: [{ label: "Internet & Broadband", amount: 3000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 8,
    overtime_hourly_rate: 750,
    bank_name: "Axis Bank",
    bank_account_last4: "3372",
    ifsc_code: "UTIB0000318",
    pan_number: "AFEPK3372M",
  },
  {
    email: "ananya.sharma@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 52000,
    hra: 20800,
    special_allowance: 24200,
    other_allowances_json: [{ label: "Internet & Broadband", amount: 3000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 7,
    overtime_hourly_rate: 650,
    bank_name: "HDFC Bank",
    bank_account_last4: "7745",
    ifsc_code: "HDFC0002491",
    pan_number: "BGHPS7745P",
  },
  {
    email: "vikram.deshmukh@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 55000,
    hra: 22000,
    special_allowance: 25000,
    other_allowances_json: [{ label: "On-Call Allowance", amount: 3000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 7.5,
    overtime_hourly_rate: 700,
    bank_name: "Kotak Mahindra Bank",
    bank_account_last4: "6618",
    ifsc_code: "KKBK0000642",
    pan_number: "BKCPD6618Q",
  },
  {
    email: "sneha.iyer@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 45000,
    hra: 18000,
    special_allowance: 20000,
    other_allowances_json: [{ label: "Internet & Broadband", amount: 2000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 5,
    overtime_hourly_rate: 550,
    bank_name: "ICICI Bank",
    bank_account_last4: "2059",
    ifsc_code: "ICIC0001822",
    pan_number: "CLBPI2059N",
  },
  {
    email: "karthik.rajan@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 42000,
    hra: 16800,
    special_allowance: 19200,
    other_allowances_json: [{ label: "Design & 3D Tools", amount: 2000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 5,
    overtime_hourly_rate: 525,
    bank_name: "State Bank of India",
    bank_account_last4: "5583",
    ifsc_code: "SBIN0004421",
    pan_number: "DNJPR5583F",
  },
  {
    email: "meera.joshi@aurelia-jewels.com",
    pay_type: "monthly",
    currency: "INR",
    basic_salary: 38000,
    hra: 15200,
    special_allowance: 16800,
    other_allowances_json: [{ label: "Internet & Broadband", amount: 2000 }],
    pf_percent: 12,
    esi_percent: 0,
    professional_tax: 200,
    tds_percent: 3,
    overtime_hourly_rate: 475,
    bank_name: "Axis Bank",
    bank_account_last4: "8910",
    ifsc_code: "UTIB0001092",
    pan_number: "EAKPJ8910C",
  },
];

async function seedPayroll() {
  try {
    await sequelize.authenticate();
    console.log("Database connected. Seeding Payroll module data...");

    const actor =
      (await User.findOne({ where: { role: "Super Admin" } })) ||
      (await User.findOne({ where: { role: "Admin" } }));
    const actorPayload = actor
      ? { id: actor.id, username: actor.username, email: actor.email, role: actor.role }
      : { id: null, username: "System Seed", email: "admin@atelier.com", role: "Super Admin" };

    // 1. Upsert salary structures for all matched Aurelia Jewellery employees
    let configuredCount = 0;
    const empByEmail = new Map();

    for (const profile of SALARY_PROFILES) {
      const emp = await Employee.findOne({ where: { email: profile.email } });
      if (!emp) {
        console.warn(`  [skip] Employee not found: ${profile.email}`);
        continue;
      }
      empByEmail.set(profile.email, emp);

      const { email, ...payload } = profile;
      await payrollService.upsertSalaryStructure(
        emp.id,
        {
          ...payload,
          effective_from: "2026-04-01",
          is_active: true,
        },
        actorPayload
      );
      configuredCount++;
    }
    console.log(`Configured salary structures for ${configuredCount} employees.`);

    if (configuredCount === 0) {
      console.log("No matching employees found. Run `npm run seed:jewellery` first.");
      process.exit(0);
    }

    const now = new Date();
    const curMonth = now.getMonth() + 1;
    const curYear = now.getFullYear();
    const prevDate = new Date(curYear, curMonth - 2, 1);
    const prevMonth = prevDate.getMonth() + 1;
    const prevYear = prevDate.getFullYear();

    // 2. Seed Previous Month Payroll Run -> Paid (so employees immediately see a Paid payslip + PDF + YTD)
    let prevRun = await PayrollRun.findOne({
      where: { month: prevMonth, year: prevYear },
    });

    if (!prevRun) {
      console.log(`Generating previous month payroll run (${prevMonth}/${prevYear})...`);
      const generatedPrev = await payrollService.generatePayrollRun(
        {
          month: prevMonth,
          year: prevYear,
          expected_working_days: 21,
          apply_lop: false,
          notes: "Aurelia Fine Jewellery — Monthly Salary Cycle (Disbursed via NEFT)",
        },
        actorPayload
      );

      // Enrich previous month payslips with realistic full-month attendance & milestone bonuses
      const bonusByEmail = {
        "ananya.sharma@aurelia-jewels.com": {
          bonus_amount: 5000,
          remarks: "Storefront PDP & Live Gold Rate Widget launch bonus",
        },
        "vikram.deshmukh@aurelia-jewels.com": {
          bonus_amount: 4500,
          remarks: "Razorpay & ERP sync zero-downtime delivery bonus",
        },
        "priya.nair@aurelia-jewels.com": {
          reimbursement_amount: 2500,
          remarks: "Client showroom travel & review reimbursement",
        },
      };

      const prevSlips = await Payslip.findAll({
        where: { payroll_run_id: generatedPrev.id },
        include: [{ model: Employee, as: "employee" }],
      });

      for (const slip of prevSlips) {
        await slip.update({
          present_days: 20,
          paid_leave_days: 1,
          worked_hours: 164,
        });
        const adj = bonusByEmail[slip.employee?.email];
        if (adj) {
          await payrollService.updatePayslipAdjustments(slip.id, adj, actorPayload);
        }
      }

      await payrollService.approvePayrollRun(generatedPrev.id, actorPayload);
      const refCode = `NEFT-AURELIA-${prevYear}-${String(prevMonth).padStart(2, "0")}`;
      prevRun = await payrollService.markPayrollRunPaid(
        generatedPrev.id,
        { payment_reference: refCode },
        actorPayload
      );
      console.log(
        `  -> Marked ${prevMonth}/${prevYear} run as Paid (Ref: ${refCode}, Net: INR ${prevRun.total_net})`
      );
    } else {
      console.log(`Previous month payroll run (${prevMonth}/${prevYear}) already exists (${prevRun.status}).`);
    }

    // 3. Seed Current Month Payroll Run -> Draft (linked to live attendance records for Admin testing)
    let curRun = await PayrollRun.findOne({
      where: { month: curMonth, year: curYear },
    });

    if (!curRun) {
      console.log(`Generating current month payroll run (${curMonth}/${curYear}) as Draft...`);
      curRun = await payrollService.generatePayrollRun(
        {
          month: curMonth,
          year: curYear,
          expected_working_days: 23,
          apply_lop: false,
          notes: "Current cycle draft — linked to attendance logs, ready for review & approval",
        },
        actorPayload
      );
      console.log(
        `  -> Generated ${curMonth}/${curYear} Draft run (${curRun.employee_count} payslips, Net: INR ${curRun.total_net})`
      );
    } else {
      console.log(`Current month payroll run (${curMonth}/${curYear}) already exists (${curRun.status}).`);
    }

    console.log("Payroll seeding completed successfully!");
    process.exit(0);
  } catch (err) {
    console.error("Failed to seed payroll data:", err);
    process.exit(1);
  }
}

seedPayroll();
