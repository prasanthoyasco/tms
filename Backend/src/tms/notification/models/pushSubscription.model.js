import { sequelize } from "../../../db/index.js";
import { DataTypes } from "sequelize";

const PushSubscription = sequelize.define(
  "PushSubscription",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      comment: "User who owns this subscription",
    },
    user_email: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    endpoint: {
      type: DataTypes.STRING(512),
      allowNull: false,
      unique: true,
    },
    keys: {
      type: DataTypes.JSON,
      allowNull: false,
      comment: "Contains p256dh and auth keys",
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: "Browser/device info",
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    last_used_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "push_subscriptions",
    timestamps: true,
    indexes: [
      { fields: ["user_id"] },
      { fields: ["endpoint"], unique: true },
      { fields: ["is_active"] },
    ],
  }
);

export default PushSubscription;
