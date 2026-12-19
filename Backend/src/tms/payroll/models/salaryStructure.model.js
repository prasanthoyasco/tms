import { DataTypes } from "sequelize";
import { sequelize } from "../../../db/index.js";

const SalaryStructure = sequelize.define(
  "SalaryStructure",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
      references: {
        model: "employees",
        key: "id",
      },
    },
    pay_type: {
      type: DataTypes.ENUM("monthly", "hourly"),
      allowNull: false,
      defaultValue: "monthly",
    },
    currency: {
      type: DataTypes.STRING(8),
      allowNull: false,
      defaultValue: "INR",
    },
    basic_salary: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    hra: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    special_allowance: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    other_allowances_json: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
    },
    pf_percent: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 12,
    },
    esi_percent: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0.75,
    },
    professional_tax: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 200,
    },
    tds_percent: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    overtime_hourly_rate: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    bank_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    bank_account_last4: {
      type: DataTypes.STRING(4),
      allowNull: true,
    },
    ifsc_code: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    pan_number: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    effective_from: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    updated_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    tableName: "employee_salary_structures",
    timestamps: true,
  }
);

export default SalaryStructure;
