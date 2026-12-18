import Task from "./task.models.js";
import Project from "../../project/models/project.models.js";
import Employee from "../../employee/models/employee.model.js";
import TaskDiscussion from "./taskdiscussion.models.js";
import TaskAssignee from "./taskAssignee.model.js";
import Tasktiming from "./tasktiming.models.js";
import TaskSubtask from "./taskSubtask.model.js";
import TaskDependency from "./taskDependency.model.js";
import "../../project/models/index.js";

// ===== Associations =====
Task.belongsTo(Project, {
  foreignKey: "project_id",
  as: "project",
});

Project.hasMany(Task, {
  foreignKey: "project_id",
  as: "tasks",
});

// Multi-assignee N:M association
Task.belongsToMany(Employee, {
  through: TaskAssignee,
  foreignKey: "task_id",
  otherKey: "employee_id",
  as: "assignees",
});

Employee.belongsToMany(Task, {
  through: TaskAssignee,
  foreignKey: "employee_id",
  otherKey: "task_id",
  as: "assignedTasks",
});

Task.hasMany(TaskAssignee, {
  foreignKey: "task_id",
  as: "taskAssignees",
});

TaskAssignee.belongsTo(Task, {
  foreignKey: "task_id",
  as: "task",
});

TaskAssignee.belongsTo(Employee, {
  foreignKey: "employee_id",
  as: "employee",
});

// Timing Associations
Task.hasMany(Tasktiming, {
  foreignKey: "task_id",
  as: "timings",
});

Tasktiming.belongsTo(Task, {
  foreignKey: "task_id",
  as: "task",
});

Tasktiming.belongsTo(Employee, {
  foreignKey: "employee_id",
  as: "employee",
});

// Subtask Associations
Task.hasMany(TaskSubtask, {
  foreignKey: "task_id",
  as: "subtasks",
});

TaskSubtask.belongsTo(Task, {
  foreignKey: "task_id",
  as: "task",
});

// Dependency Associations
Task.hasMany(TaskDependency, {
  foreignKey: "task_id",
  as: "dependencies",
});

TaskDependency.belongsTo(Task, {
  foreignKey: "task_id",
  as: "task",
});

TaskDependency.belongsTo(Task, {
  foreignKey: "depends_on_task_id",
  as: "prerequisite",
});

// Discussion Associations
Task.hasMany(TaskDiscussion, {
  foreignKey: "task_id",
  as: "discussions",
});

TaskDiscussion.belongsTo(Task, {
  foreignKey: "task_id",
  as: "task",
});

export {
  Task,
  Project,
  Employee,
  TaskDiscussion,
  TaskAssignee,
  Tasktiming,
  TaskSubtask,
  TaskDependency,
};
