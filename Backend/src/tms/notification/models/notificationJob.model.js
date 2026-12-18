import { DataTypes } from "sequelize";
import { sequelize } from "../../../db/index.js";

const NotificationJob = sequelize.define(
  "notification_job",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    channel: {
      type: DataTypes.ENUM("email", "push"),
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    payload: {
      type: DataTypes.JSON,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("pending", "processing", "completed", "failed"),
      allowNull: false,
      defaultValue: "pending",
    },
    attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    max_attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 5,
    },
    next_run_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    last_error: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "notification_jobs",
    timestamps: true,
    indexes: [
      { fields: ["status", "next_run_at"] },
    ],
  }
);

export default NotificationJob;
