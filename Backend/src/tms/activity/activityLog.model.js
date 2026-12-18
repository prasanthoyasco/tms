import { DataTypes } from "sequelize";
import { sequelize } from "../../db/index.js";

const ActivityLog = sequelize.define(
  "ActivityLog",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    entity_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    entity_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    action: {
      type: DataTypes.STRING(60),
      allowNull: false,
    },
    actor_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    actor_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    changes_json: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
  },
  {
    tableName: "activity_logs",
    timestamps: true,
    updatedAt: false,
  }
);

export default ActivityLog;
