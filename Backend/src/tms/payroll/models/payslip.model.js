import { DataTypes } from "sequelize";
import { sequelize } from "../../../db/index.js";

const Payslip = sequelize.define(
  "Payslip",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    payslip_number: {
      type: DataTypes.STRING(40),
      allowNull: false,
      unique: true,
    },
    payroll_run_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "payroll_runs",
        key: "id",
      },
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "employees",
        key: "id",
      },
    },
    salary_structure_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "employee_salary_structures",
        key: "id",
      },
    },
    currency: {
      type: DataTypes.STRING(8),
      allowNull: false,
      defaultValue: "INR",
    },
    working_days: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 22,
    },
    present_days: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    half_days: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    paid_leave_days: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    lop_days: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    worked_hours: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    overtime_hours: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    bonus_amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    reimbursement_amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    custom_deduction_amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    custom_deduction_note: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    earnings_json: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
    },
    deductions_json: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
    },
    gross_pay: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    total_deductions: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    net_pay: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    payment_status: {
      type: DataTypes.ENUM("Pending", "Paid", "On Hold"),
      allowNull: false,
      defaultValue: "Pending",
    },
    payment_reference: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "payslips",
    timestamps: true,
  }
);

export default Payslip;
