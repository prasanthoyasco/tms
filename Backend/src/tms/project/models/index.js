import Project from "./project.models.js";
import ProjectMember from "./projectMember.model.js";
import Employee from "../../employee/models/employee.model.js";

Project.belongsToMany(Employee, {
  through: ProjectMember,
  foreignKey: "project_id",
  otherKey: "employee_id",
  as: "members",
});

Employee.belongsToMany(Project, {
  through: ProjectMember,
  foreignKey: "employee_id",
  otherKey: "project_id",
  as: "memberProjects",
});

Project.hasMany(ProjectMember, {
  foreignKey: "project_id",
  as: "projectMembers",
});

ProjectMember.belongsTo(Project, {
  foreignKey: "project_id",
  as: "project",
});

ProjectMember.belongsTo(Employee, {
  foreignKey: "employee_id",
  as: "employee",
});

export { Project, ProjectMember, Employee };
