"use strict";

/**
 * Idempotent baseline migration creating the legacy core tables on a fresh database.
 * Existing tables are skipped so running on an already-initialized database is safe.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const existingTablesRaw = await queryInterface.showAllTables();
    const existingTables = new Set(
      existingTablesRaw.map((t) =>
        typeof t === "string"
          ? t.toLowerCase()
          : String(Object.values(t)[0]).toLowerCase()
      )
    );

    const auditColumns = {
      created_by: { type: Sequelize.UUID, allowNull: true },
      updated_by: { type: Sequelize.UUID, allowNull: true },
      deleted_by: { type: Sequelize.UUID, allowNull: true },
      created_by_name: { type: Sequelize.STRING, allowNull: true },
      updated_by_name: { type: Sequelize.STRING, allowNull: true },
      deleted_by_name: { type: Sequelize.STRING, allowNull: true },
      created_by_email: { type: Sequelize.STRING, allowNull: true },
      updated_by_email: { type: Sequelize.STRING, allowNull: true },
      deleted_by_email: { type: Sequelize.STRING, allowNull: true },
    };

    if (!existingTables.has("endusers")) {
      await queryInterface.createTable("endusers", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        role: {
          type: Sequelize.ENUM("Super Admin", "Admin", "employee"),
          allowNull: false,
        },
        username: { type: Sequelize.STRING(50), allowNull: false },
        email: { type: Sequelize.STRING(60), unique: true, allowNull: false },
        password: { type: Sequelize.STRING(255), allowNull: false },
        phone: { type: Sequelize.STRING(15), allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        token: { type: Sequelize.TEXT, allowNull: true },
        ...auditColumns,
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
    }

    if (!existingTables.has("employees")) {
      await queryInterface.createTable("employees", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        name: { type: Sequelize.STRING(100), allowNull: false },
        email: { type: Sequelize.STRING(60), unique: true, allowNull: false },
        phone: { type: Sequelize.STRING(15), unique: true, allowNull: true },
        image_url: { type: Sequelize.STRING, allowNull: true },
        position: { type: Sequelize.STRING(100), allowNull: true },
        department: {
          type: Sequelize.ENUM(
            "HR",
            "Finance",
            "IT",
            "Operations",
            "Marketing",
            "Sales"
          ),
          allowNull: true,
        },
        hire_date: { type: Sequelize.DATE, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        ...auditColumns,
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
    }

    if (!existingTables.has("attendances")) {
      await queryInterface.createTable("attendances", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        employee_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "employees", key: "id" },
          onDelete: "CASCADE",
        },
        date: { type: Sequelize.DATEONLY, allowNull: false },
        sign_in: { type: Sequelize.TIME, allowNull: true },
        sign_out: { type: Sequelize.TIME, allowNull: true },
        check_time: { type: Sequelize.TEXT("long"), allowNull: true },
        duration_hours: { type: Sequelize.FLOAT, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
        deletedAt: { type: Sequelize.DATE, allowNull: true },
      });
      await queryInterface.addIndex("attendances", ["employee_id", "date"], {
        unique: true,
      });
    }

    if (!existingTables.has("project")) {
      await queryInterface.createTable("project", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        name: { type: Sequelize.STRING(100), allowNull: false },
        description: { type: Sequelize.TEXT, allowNull: true },
        start_date: { type: Sequelize.DATE, allowNull: true },
        end_date: { type: Sequelize.DATE, allowNull: true },
        status: {
          type: Sequelize.ENUM(
            "Not Started",
            "In Progress",
            "Completed",
            "On Hold",
            "Cancelled"
          ),
          allowNull: true,
        },
        timetaken: { type: Sequelize.TIME, allowNull: true },
        project_lead: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "employees", key: "id" },
        },
        given_enddate: { type: Sequelize.DATE, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        attachments: { type: Sequelize.JSON, allowNull: true },
        team_members: { type: Sequelize.JSON, allowNull: true },
        ...auditColumns,
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
        deletedAt: { type: Sequelize.DATE, allowNull: true },
      });
    }

    if (!existingTables.has("task")) {
      await queryInterface.createTable("task", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        title: { type: Sequelize.STRING(100), allowNull: false },
        description: { type: Sequelize.TEXT, allowNull: true },
        notes: { type: Sequelize.TEXT, allowNull: true },
        due_date_and_time: { type: Sequelize.DATE, allowNull: true },
        start_date: { type: Sequelize.DATE, allowNull: true },
        end_date: { type: Sequelize.DATE, allowNull: true },
        total_hours: { type: Sequelize.FLOAT, allowNull: true },
        status: {
          type: Sequelize.ENUM(
            "Not Started",
            "In Progress",
            "Completed",
            "On Hold",
            "Cancelled"
          ),
          allowNull: true,
        },
        timetaken: { type: Sequelize.TIME, allowNull: true },
        priority: {
          type: Sequelize.ENUM("Low", "Medium", "High"),
          allowNull: true,
        },
        project_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "project", key: "id" },
          onDelete: "CASCADE",
        },
        assigned_to: { type: Sequelize.TEXT, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        attachments: { type: Sequelize.JSON, allowNull: true },
        ...auditColumns,
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
        deletedAt: { type: Sequelize.DATE, allowNull: true },
      });
    }

    if (!existingTables.has("tasktimings")) {
      await queryInterface.createTable("tasktimings", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        task_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "task", key: "id" },
          onDelete: "CASCADE",
        },
        start_time: { type: Sequelize.DATE, allowNull: true },
        end_time: { type: Sequelize.DATE, allowNull: true },
        duration_hours: { type: Sequelize.FLOAT, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
        deletedAt: { type: Sequelize.DATE, allowNull: true },
      });
    }

    if (!existingTables.has("task_discussion")) {
      await queryInterface.createTable("task_discussion", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        task_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "task", key: "id" },
          onDelete: "CASCADE",
        },
        user_id: { type: Sequelize.UUID, allowNull: false },
        user_name: { type: Sequelize.STRING, allowNull: true },
        user_email: { type: Sequelize.STRING, allowNull: true },
        user_role: { type: Sequelize.STRING, allowNull: true },
        user_image: { type: Sequelize.STRING, allowNull: true },
        message: { type: Sequelize.TEXT, allowNull: true },
        attachments: { type: Sequelize.JSON, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
        deletedAt: { type: Sequelize.DATE, allowNull: true },
      });
    }

    if (!existingTables.has("notifications")) {
      await queryInterface.createTable("notifications", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        user_id: { type: Sequelize.UUID, allowNull: false },
        user_email: { type: Sequelize.STRING, allowNull: false },
        type: {
          type: Sequelize.ENUM(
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
        title: { type: Sequelize.STRING(255), allowNull: false },
        message: { type: Sequelize.TEXT, allowNull: false },
        task_id: { type: Sequelize.UUID, allowNull: true },
        project_id: { type: Sequelize.UUID, allowNull: true },
        metadata: { type: Sequelize.JSON, allowNull: true },
        is_read: { type: Sequelize.BOOLEAN, defaultValue: false },
        read_at: { type: Sequelize.DATE, allowNull: true },
        is_sent: { type: Sequelize.BOOLEAN, defaultValue: false },
        sent_at: { type: Sequelize.DATE, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      await queryInterface.addIndex("notifications", ["user_id"]);
      await queryInterface.addIndex("notifications", ["task_id"]);
      await queryInterface.addIndex("notifications", ["type"]);
      await queryInterface.addIndex("notifications", ["is_read"]);
      await queryInterface.addIndex("notifications", ["createdAt"]);
    }

    if (!existingTables.has("push_subscriptions")) {
      await queryInterface.createTable("push_subscriptions", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        user_id: { type: Sequelize.UUID, allowNull: false },
        user_email: { type: Sequelize.STRING, allowNull: false },
        endpoint: { type: Sequelize.STRING(512), allowNull: false, unique: true },
        keys: { type: Sequelize.JSON, allowNull: false },
        user_agent: { type: Sequelize.TEXT, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
        last_used_at: { type: Sequelize.DATE, allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      await queryInterface.addIndex("push_subscriptions", ["user_id"]);
      await queryInterface.addIndex("push_subscriptions", ["is_active"]);
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable("push_subscriptions");
    await queryInterface.dropTable("notifications");
    await queryInterface.dropTable("task_discussion");
    await queryInterface.dropTable("tasktimings");
    await queryInterface.dropTable("task");
    await queryInterface.dropTable("project");
    await queryInterface.dropTable("attendances");
    await queryInterface.dropTable("employees");
    await queryInterface.dropTable("endusers");
  },
};
