import { sequelize } from "../../../db/index.js";
import { DataTypes } from "sequelize";

const Tasktiming = sequelize.define(
  "tasktiming",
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
      allowNull: true,
      references: {
        model: "employees",
        key: "id",
      },
    },
    source: {
      type: DataTypes.ENUM("auto", "manual"),
      allowNull: false,
      defaultValue: "auto",
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    start_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    end_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    duration_hours: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
  },
  {
    tableName: "tasktimings",
    timestamps: true,
    paranoid: true,
  }
);

export default Tasktiming;
