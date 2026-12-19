"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const existingTablesRaw = await queryInterface.showAllTables();
    const existingTables = new Set(
      existingTablesRaw.map((t) =>
        typeof t === "string"
          ? t.toLowerCase()
          : String(Object.values(t)[0]).toLowerCase()
      )
    );

    if (!existingTables.has("employee_salary_structures")) {
      await queryInterface.createTable("employee_salary_structures", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        employee_id: {
          type: Sequelize.UUID,
          allowNull: false,
          unique: true,
          references: {
            model: "employees",
            key: "id",
          },
          onDelete: "CASCADE",
        },
        pay_type: {
          type: Sequelize.ENUM("monthly", "hourly"),
          allowNull: false,
          defaultValue: "monthly",
        },
        currency: {
          type: Sequelize.STRING(8),
          allowNull: false,
          defaultValue: "INR",
        },
        basic_salary: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        hra: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        special_allowance: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        other_allowances_json: {
          type: Sequelize.JSON,
          allowNull: true,
        },
        pf_percent: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 12,
        },
        esi_percent: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0.75,
        },
        professional_tax: {
          type: Sequelize.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 200,
        },
        tds_percent: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0,
        },
        overtime_hourly_rate: {
          type: Sequelize.DECIMAL(10, 2),
          allowNull: true,
        },
        bank_name: {
          type: Sequelize.STRING(100),
          allowNull: true,
        },
        bank_account_last4: {
          type: Sequelize.STRING(4),
          allowNull: true,
        },
        ifsc_code: {
          type: Sequelize.STRING(20),
          allowNull: true,
        },
        pan_number: {
          type: Sequelize.STRING(20),
          allowNull: true,
        },
        effective_from: {
          type: Sequelize.DATEONLY,
          allowNull: true,
        },
        is_active: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        created_by: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        updated_by: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("employee_salary_structures", ["employee_id"]);
    }

    if (!existingTables.has("payroll_runs")) {
      await queryInterface.createTable("payroll_runs", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        month: {
          type: Sequelize.INTEGER,
          allowNull: false,
        },
        year: {
          type: Sequelize.INTEGER,
          allowNull: false,
        },
        period_start: {
          type: Sequelize.DATEONLY,
          allowNull: false,
        },
        period_end: {
          type: Sequelize.DATEONLY,
          allowNull: false,
        },
        expected_working_days: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 22,
        },
        apply_lop: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        currency: {
          type: Sequelize.STRING(8),
          allowNull: false,
          defaultValue: "INR",
        },
        status: {
          type: Sequelize.ENUM("Draft", "Reviewed", "Approved", "Paid", "Cancelled"),
          allowNull: false,
          defaultValue: "Draft",
        },
        employee_count: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        total_gross: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false,
          defaultValue: 0,
        },
        total_deductions: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false,
          defaultValue: 0,
        },
        total_net: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false,
          defaultValue: 0,
        },
        notes: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        generated_by: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        generated_by_name: {
          type: Sequelize.STRING(100),
          allowNull: true,
        },
        approved_by: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        approved_by_name: {
          type: Sequelize.STRING(100),
          allowNull: true,
        },
        approved_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        paid_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("payroll_runs", ["year", "month"]);
      await queryInterface.addIndex("payroll_runs", ["status"]);
    }

    if (!existingTables.has("payslips")) {
      await queryInterface.createTable("payslips", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        payslip_number: {
          type: Sequelize.STRING(40),
          allowNull: false,
          unique: true,
        },
        payroll_run_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: {
            model: "payroll_runs",
            key: "id",
          },
          onDelete: "CASCADE",
        },
        employee_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: {
            model: "employees",
            key: "id",
          },
          onDelete: "CASCADE",
        },
        salary_structure_id: {
          type: Sequelize.UUID,
          allowNull: true,
          references: {
            model: "employee_salary_structures",
            key: "id",
          },
          onDelete: "SET NULL",
        },
        currency: {
          type: Sequelize.STRING(8),
          allowNull: false,
          defaultValue: "INR",
        },
        working_days: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 22,
        },
        present_days: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0,
        },
        half_days: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        paid_leave_days: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0,
        },
        lop_days: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0,
        },
        worked_hours: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0,
        },
        overtime_hours: {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0,
        },
        bonus_amount: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        reimbursement_amount: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        custom_deduction_amount: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        custom_deduction_note: {
          type: Sequelize.STRING(255),
          allowNull: true,
        },
        earnings_json: {
          type: Sequelize.JSON,
          allowNull: false,
        },
        deductions_json: {
          type: Sequelize.JSON,
          allowNull: false,
        },
        gross_pay: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        total_deductions: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        net_pay: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        payment_status: {
          type: Sequelize.ENUM("Pending", "Paid", "On Hold"),
          allowNull: false,
          defaultValue: "Pending",
        },
        payment_reference: {
          type: Sequelize.STRING(100),
          allowNull: true,
        },
        paid_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        remarks: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("payslips", ["payroll_run_id", "employee_id"], {
        unique: true,
        name: "payslips_run_employee_unique",
      });
      await queryInterface.addIndex("payslips", ["employee_id"]);
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable("payslips");
    await queryInterface.dropTable("payroll_runs");
    await queryInterface.dropTable("employee_salary_structures");
  },
};
