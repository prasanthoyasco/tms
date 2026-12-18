import attendance from "./attendance.model.js";
import employee from "./employee.model.js";
import Project from "../../project/models/project.models.js";

employee.hasMany(attendance, {
  foreignKey: "employee_id",
  as: "attendances",
});
attendance.belongsTo(employee, {
  foreignKey: "employee_id",
  as: "employee",
});

Project.belongsTo(employee, {
  foreignKey: "project_lead",
  as: "lead",
});
