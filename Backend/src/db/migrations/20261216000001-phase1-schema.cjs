"use strict";

const { v4: uuidv4 } = require("uuid");

module.exports = {
  async up(queryInterface, Sequelize) {
    const existingTablesRaw = await queryInterface.showAllTables();
    const existingTables = new Set(
      existingTablesRaw.map((t) =>
        typeof t === "string" ? t.toLowerCase() : String(Object.values(t)[0]).toLowerCase()
      )
    );

    if (!existingTables.has("user_sessions")) {
      await queryInterface.createTable("user_sessions", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        user_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "endusers", key: "id" },
          onDelete: "CASCADE",
        },
        refresh_token_hash: {
          type: Sequelize.STRING(128),
          allowNull: false,
        },
        user_agent: {
          type: Sequelize.STRING(512),
          allowNull: true,
        },
        ip_address: {
          type: Sequelize.STRING(64),
          allowNull: true,
        },
        expires_at: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        revoked_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("user_sessions", ["user_id"]);
      await queryInterface.addIndex("user_sessions", ["expires_at"]);
    }

    if (!existingTables.has("password_reset_otps")) {
      await queryInterface.createTable("password_reset_otps", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        email: {
          type: Sequelize.STRING(60),
          allowNull: false,
        },
        otp_token: {
          type: Sequelize.UUID,
          allowNull: false,
          unique: true,
        },
        otp_hash: {
          type: Sequelize.STRING(255),
          allowNull: false,
        },
        attempts: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        expires_at: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        used_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("password_reset_otps", ["email", "createdAt"]);
      await queryInterface.addIndex("password_reset_otps", ["expires_at"]);
    }

    if (!existingTables.has("task_assignees")) {
      await queryInterface.createTable("task_assignees", {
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
        employee_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "employees", key: "id" },
          onDelete: "CASCADE",
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("task_assignees", ["task_id", "employee_id"], {
        unique: true,
      });
      await queryInterface.addIndex("task_assignees", ["employee_id"]);
    }

    // Backfill task_assignees from legacy task.assigned_to values
    if (existingTables.has("task") && existingTables.has("employees")) {
      const [tasks] = await queryInterface.sequelize.query(
        "SELECT id, assigned_to FROM task WHERE assigned_to IS NOT NULL AND assigned_to <> ''"
      );
      const [employees] = await queryInterface.sequelize.query(
        "SELECT id FROM employees"
      );
      const validEmpIds = new Set(employees.map((e) => String(e.id)));
      const now = new Date();

      for (const t of tasks) {
        let ids = [];
        const raw = String(t.assigned_to).trim();
        if (raw.startsWith("[")) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) ids = parsed.map(String);
          } catch {
            ids = [];
          }
        } else {
          ids = [raw];
        }

        for (const empId of new Set(ids)) {
          if (!validEmpIds.has(empId)) continue;
          await queryInterface.sequelize.query(
            `INSERT IGNORE INTO task_assignees (id, task_id, employee_id, createdAt, updatedAt)
             VALUES (:id, :task_id, :employee_id, :createdAt, :updatedAt)`,
            {
              replacements: {
                id: uuidv4(),
                task_id: t.id,
                employee_id: empId,
                createdAt: now,
                updatedAt: now,
              },
            }
          );
        }
      }
    }

    if (!existingTables.has("notification_jobs")) {
      await queryInterface.createTable("notification_jobs", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        channel: {
          type: Sequelize.ENUM("email", "push"),
          allowNull: false,
        },
        type: {
          type: Sequelize.STRING(100),
          allowNull: false,
        },
        payload: {
          type: Sequelize.JSON,
          allowNull: false,
        },
        status: {
          type: Sequelize.ENUM("pending", "processing", "completed", "failed"),
          allowNull: false,
          defaultValue: "pending",
        },
        attempts: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        max_attempts: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 5,
        },
        next_run_at: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        last_error: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("notification_jobs", ["status", "next_run_at"]);
    }

    // Upgrade tasktimings.start_time and end_time from TIME to DATETIME safely
    if (existingTables.has("tasktimings")) {
      const desc = await queryInterface.describeTable("tasktimings");
      const startType = String(desc.start_time?.type || "").toUpperCase();
      const endType = String(desc.end_time?.type || "").toUpperCase();

      if (startType === "TIME") {
        await queryInterface.addColumn("tasktimings", "start_time_dt", {
          type: Sequelize.DATE,
          allowNull: true,
        });
        await queryInterface.sequelize.query(
          `UPDATE tasktimings
           SET start_time_dt = STR_TO_DATE(CONCAT(DATE(createdAt), ' ', start_time), '%Y-%m-%d %H:%i:%s')
           WHERE start_time IS NOT NULL`
        );
        await queryInterface.removeColumn("tasktimings", "start_time");
        await queryInterface.renameColumn("tasktimings", "start_time_dt", "start_time");
      }

      if (endType === "TIME") {
        await queryInterface.addColumn("tasktimings", "end_time_dt", {
          type: Sequelize.DATE,
          allowNull: true,
        });
        await queryInterface.sequelize.query(
          `UPDATE tasktimings
           SET end_time_dt = STR_TO_DATE(CONCAT(DATE(createdAt), ' ', end_time), '%Y-%m-%d %H:%i:%s')
           WHERE end_time IS NOT NULL`
        );
        await queryInterface.removeColumn("tasktimings", "end_time");
        await queryInterface.renameColumn("tasktimings", "end_time_dt", "end_time");
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable("notification_jobs");
    await queryInterface.dropTable("task_assignees");
    await queryInterface.dropTable("password_reset_otps");
    await queryInterface.dropTable("user_sessions");
  },
};
