import { DataTypes } from "sequelize";
import { sequelize } from "../../db/index.js";

const UserPreference = sequelize.define(
  "UserPreference",
  {
    user_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      references: {
        model: "endusers",
        key: "id",
      },
      onDelete: "CASCADE",
    },
    email_notifications: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    task_notifications: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    mention_notifications: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    attendance_reminders: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    daily_digest: {
      type: DataTypes.ENUM("off", "morning", "evening"),
      allowNull: false,
      defaultValue: "morning",
    },
    timezone: {
      type: DataTypes.STRING(64),
      allowNull: false,
      defaultValue: "Asia/Kolkata",
    },
    preferences_json: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: {},
    },
  },
  {
    tableName: "user_preferences",
    timestamps: true,
  }
);

export default UserPreference;
