import { DataTypes } from "sequelize";
import { sequelize } from "../../../db/index.js";

const TaskAssignee = sequelize.define(
  "task_assignee",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    task_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "task",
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
  },
  {
    tableName: "task_assignees",
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ["task_id", "employee_id"],
      },
      {
        fields: ["employee_id"],
      },
    ],
  }
);

export default TaskAssignee;
