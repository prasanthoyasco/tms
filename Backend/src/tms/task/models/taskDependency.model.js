import { DataTypes } from "sequelize";
import { sequelize } from "../../../db/index.js";

const TaskDependency = sequelize.define(
  "TaskDependency",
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
      onDelete: "CASCADE",
    },
    depends_on_task_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "task",
        key: "id",
      },
      onDelete: "CASCADE",
    },
  },
  {
    tableName: "task_dependencies",
    timestamps: true,
    indexes: [
      { unique: true, fields: ["task_id", "depends_on_task_id"] },
      { fields: ["depends_on_task_id"] },
    ],
  }
);

export default TaskDependency;
