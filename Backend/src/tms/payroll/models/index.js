import Employee from "../../employee/models/employee.model.js";
import SalaryStructure from "./salaryStructure.model.js";
import PayrollRun from "./payrollRun.model.js";
import Payslip from "./payslip.model.js";

Employee.hasOne(SalaryStructure, {
  foreignKey: "employee_id",
  as: "salaryStructure",
});
SalaryStructure.belongsTo(Employee, {
  foreignKey: "employee_id",
  as: "employee",
});

PayrollRun.hasMany(Payslip, {
  foreignKey: "payroll_run_id",
  as: "payslips",
});
Payslip.belongsTo(PayrollRun, {
  foreignKey: "payroll_run_id",
  as: "payrollRun",
});

Employee.hasMany(Payslip, {
  foreignKey: "employee_id",
  as: "payslips",
});
Payslip.belongsTo(Employee, {
  foreignKey: "employee_id",
  as: "employee",
});

SalaryStructure.hasMany(Payslip, {
  foreignKey: "salary_structure_id",
  as: "payslips",
});
Payslip.belongsTo(SalaryStructure, {
  foreignKey: "salary_structure_id",
  as: "salaryStructure",
});

export { SalaryStructure, PayrollRun, Payslip };
