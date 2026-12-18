import { sequelize } from "../../../db/index.js";
import { DataTypes } from "sequelize";
import Task from "./task.models.js";
import Employee from "../../employee/models/employee.model.js";

const TaskDiscussion = sequelize.define(
    "task_discussion",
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
                model: Task,
                key: "id",
            },
        },
        user_id: {
            type: DataTypes.UUID,
            allowNull: false,
            // Removed strict FK reference to allow both User and Employee IDs
            // references: { model: Employee, key: "id" },
            comment: "ID of the person who posted (User or Employee)",
        },
        user_name: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        user_email: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        user_role: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        user_image: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        message: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        attachments: {
            type: DataTypes.JSON, // Array of { name, url, type, key }
            defaultValue: [],
        },
        is_active: {
            type: DataTypes.BOOLEAN,
            defaultValue: true,
        },
    },
    {
        tableName: "task_discussion",
        freezeTableName: true,
        timestamps: true,
        paranoid: true,
    }
);

export default TaskDiscussion;
