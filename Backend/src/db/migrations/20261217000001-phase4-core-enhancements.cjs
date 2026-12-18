"use strict";

const { v4: uuidv4 } = require("uuid");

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

    // 4.1 Task Subtasks table
    if (!existingTables.has("task_subtasks")) {
      await queryInterface.createTable("task_subtasks", {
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
        title: {
          type: Sequelize.STRING(255),
          allowNull: false,
        },
        is_completed: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        },
        sort_order: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        completed_by: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        completed_at: {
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
      await queryInterface.addIndex("task_subtasks", ["task_id", "sort_order"]);
    }

    // 4.1 & 4.4 Add estimated_hours, tags, recurrence_rule, recurrence_parent_id to task
    if (existingTables.has("task")) {
      const taskDesc = await queryInterface.describeTable("task");
      if (!taskDesc.estimated_hours) {
        await queryInterface.addColumn("task", "estimated_hours", {
          type: Sequelize.FLOAT,
          allowNull: true,
        });
      }
      if (!taskDesc.tags) {
        await queryInterface.addColumn("task", "tags", {
          type: Sequelize.JSON,
          allowNull: true,
        });
      }
      if (!taskDesc.recurrence_rule) {
        await queryInterface.addColumn("task", "recurrence_rule", {
          type: Sequelize.JSON,
          allowNull: true,
        });
      }
      if (!taskDesc.recurrence_parent_id) {
        await queryInterface.addColumn("task", "recurrence_parent_id", {
          type: Sequelize.UUID,
          allowNull: true,
        });
      }
    }

    // 4.2 Per-employee time attribution on tasktimings
    if (existingTables.has("tasktimings")) {
      const ttDesc = await queryInterface.describeTable("tasktimings");
      if (!ttDesc.employee_id) {
        await queryInterface.addColumn("tasktimings", "employee_id", {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: "employees", key: "id" },
          onDelete: "SET NULL",
        });
        await queryInterface.addIndex("tasktimings", ["task_id", "employee_id"]);
      }
      if (!ttDesc.source) {
        await queryInterface.addColumn("tasktimings", "source", {
          type: Sequelize.ENUM("auto", "manual"),
          allowNull: false,
          defaultValue: "auto",
        });
      }
      if (!ttDesc.notes) {
        await queryInterface.addColumn("tasktimings", "notes", {
          type: Sequelize.TEXT,
          allowNull: true,
        });
      }
    }

    // 4.3 Project members join table & Project.total_hours
    if (!existingTables.has("project_members")) {
      await queryInterface.createTable("project_members", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        project_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "project", key: "id" },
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
      await queryInterface.addIndex("project_members", ["project_id", "employee_id"], {
        unique: true,
      });
      await queryInterface.addIndex("project_members", ["employee_id"]);
    }

    if (existingTables.has("project")) {
      const projDesc = await queryInterface.describeTable("project");
      if (!projDesc.total_hours) {
        await queryInterface.addColumn("project", "total_hours", {
          type: Sequelize.FLOAT,
          allowNull: false,
          defaultValue: 0,
        });
      }

      // Backfill project_members from project.team_members JSON
      if (existingTables.has("employees")) {
        const [projects] = await queryInterface.sequelize.query(
          "SELECT id, team_members FROM project WHERE team_members IS NOT NULL"
        );
        const [employees] = await queryInterface.sequelize.query(
          "SELECT id FROM employees"
        );
        const validEmpIds = new Set(employees.map((e) => String(e.id)));
        const now = new Date();

        for (const proj of projects) {
          let members = [];
          if (Array.isArray(proj.team_members)) {
            members = proj.team_members.map(String);
          } else if (typeof proj.team_members === "string") {
            try {
              const parsed = JSON.parse(proj.team_members);
              if (Array.isArray(parsed)) members = parsed.map(String);
            } catch {
              members = [];
            }
          }

          for (const empId of new Set(members)) {
            if (!validEmpIds.has(empId)) continue;
            await queryInterface.sequelize.query(
              `INSERT IGNORE INTO project_members (id, project_id, employee_id, createdAt, updatedAt)
               VALUES (:id, :project_id, :employee_id, :createdAt, :updatedAt)`,
              {
                replacements: {
                  id: uuidv4(),
                  project_id: proj.id,
                  employee_id: empId,
                  createdAt: now,
                  updatedAt: now,
                },
              }
            );
          }
        }
      }

      // Backfill project.total_hours from task.total_hours
      if (existingTables.has("task")) {
        await queryInterface.sequelize.query(
          `UPDATE project p
           SET total_hours = COALESCE((
             SELECT SUM(COALESCE(t.total_hours, 0))
             FROM task t
             WHERE t.project_id = p.id AND t.is_active = true AND t.deletedAt IS NULL
           ), 0)`
        );
      }
    }

    // 4.4 Task Dependencies table
    if (!existingTables.has("task_dependencies")) {
      await queryInterface.createTable("task_dependencies", {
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
        depends_on_task_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "task", key: "id" },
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
      await queryInterface.addIndex(
        "task_dependencies",
        ["task_id", "depends_on_task_id"],
        { unique: true }
      );
      await queryInterface.addIndex("task_dependencies", ["depends_on_task_id"]);
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable("task_dependencies");
    await queryInterface.dropTable("project_members");
    await queryInterface.dropTable("task_subtasks");
    await queryInterface.removeColumn("project", "total_hours").catch(() => {});
    await queryInterface.removeColumn("tasktimings", "notes").catch(() => {});
    await queryInterface.removeColumn("tasktimings", "source").catch(() => {});
    await queryInterface.removeColumn("tasktimings", "employee_id").catch(() => {});
    await queryInterface.removeColumn("task", "recurrence_parent_id").catch(() => {});
    await queryInterface.removeColumn("task", "recurrence_rule").catch(() => {});
    await queryInterface.removeColumn("task", "tags").catch(() => {});
    await queryInterface.removeColumn("task", "estimated_hours").catch(() => {});
  },
};
