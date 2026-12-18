import { sequelize } from "../../../db/index.js";
import { DataTypes } from "sequelize";

const Task = sequelize.define(
  "task",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    title: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },

    description: DataTypes.TEXT,
    notes: DataTypes.TEXT,

    due_date_and_time: DataTypes.DATE,
    start_date: DataTypes.DATE,
    end_date: DataTypes.DATE,
    total_hours: DataTypes.FLOAT,
    status: {
      type: DataTypes.ENUM(
        "Not Started",
        "In Progress",
        "Completed",
        "On Hold",
        "Cancelled"
      ),
    },

    timetaken: DataTypes.TIME,

    priority: {
      type: DataTypes.ENUM("Low", "Medium", "High"),
    },

    project_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "project",
        key: "id",
      },
    },

    // assigned_to: {
    //   type: DataTypes.JSON,
    //   allowNull: false,
    //   defaultValue: [],
    // },
    assigned_to: {
  type: DataTypes.TEXT,
  allowNull: true,
},

    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },

    created_by: DataTypes.UUID,
    updated_by: DataTypes.UUID,
    deleted_by: DataTypes.UUID,

    created_by_name: DataTypes.STRING,
    updated_by_name: DataTypes.STRING,
    deleted_by_name: DataTypes.STRING,

    created_by_email: DataTypes.STRING,
    updated_by_email: DataTypes.STRING,
    deleted_by_email: DataTypes.STRING,
    attachments: {
      type: DataTypes.JSON, // Stores array of { name, url, type, key }
      defaultValue: [],
    },
    estimated_hours: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    tags: {
      type: DataTypes.JSON,
      defaultValue: [],
    },
    recurrence_rule: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    recurrence_parent_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    tableName: "task",
    freezeTableName: true,
    timestamps: true,
    paranoid: true,
  }
);


export default Task;
