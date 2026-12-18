import { DataTypes } from "sequelize";
import { sequelize } from "../../db/index.js";

const UserSession = sequelize.define(
  "UserSession",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "endusers",
        key: "id",
      },
    },
    refresh_token_hash: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
    user_agent: {
      type: DataTypes.STRING(512),
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    revoked_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "user_sessions",
    timestamps: true,
    indexes: [
      { fields: ["user_id"] },
      { fields: ["expires_at"] },
    ],
  }
);

export default UserSession;
