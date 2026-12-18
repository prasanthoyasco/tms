import { DataTypes } from "sequelize";
import { sequelize } from "../../../db/index.js";

const ProjectMember = sequelize.define(
  "ProjectMember",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    project_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "project",
        key: "id",
      },
      onDelete: "CASCADE",
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "employees",
        key: "id",
      },
      onDelete: "CASCADE",
    },
  },
  {
    tableName: "project_members",
    timestamps: true,
    indexes: [
      { unique: true, fields: ["project_id", "employee_id"] },
      { fields: ["employee_id"] },
    ],
  }
);

export default ProjectMember;
