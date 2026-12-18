import { sequelize } from "../../../db/index.js";
import { DataTypes } from "sequelize";

const Notification = sequelize.define(
  "Notification",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      comment: "User who receives the notification",
    },
    user_email: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM(
        "TASK_CREATED",
        "TASK_ASSIGNED",
        "TASK_STATUS_UPDATED",
        "TASK_UPDATED",
        "TASK_DELETED",
        "TASK_COMMENT",
        "TASK_MENTION",
        "TASK_DUE_REMINDER",
        "TASK_OVERDUE",
        "DAILY_DIGEST"
      ),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    task_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    project_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: "Additional data like old_status, new_status, etc.",
    },
    is_read: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    read_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_sent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: "Whether push notification was sent successfully",
    },
    sent_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
  },
  {
    tableName: "notifications",
    timestamps: true,
    indexes: [
      { fields: ["user_id"] },
      { fields: ["task_id"] },
      { fields: ["type"] },
      { fields: ["is_read"] },
      { fields: ["createdAt"] },
    ],
  }
);

export default Notification;
