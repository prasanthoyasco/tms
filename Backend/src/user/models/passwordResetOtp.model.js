import { DataTypes } from "sequelize";
import { sequelize } from "../../db/index.js";

const PasswordResetOtp = sequelize.define(
  "PasswordResetOtp",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING(60),
      allowNull: false,
    },
    otp_token: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
    },
    otp_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    used_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "password_reset_otps",
    timestamps: true,
    indexes: [
      { fields: ["email", "createdAt"] },
      { fields: ["expires_at"] },
    ],
  }
);

export default PasswordResetOtp;
