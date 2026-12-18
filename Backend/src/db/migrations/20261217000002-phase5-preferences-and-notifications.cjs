"use strict";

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

    if (!existingTables.has("user_preferences")) {
      await queryInterface.createTable("user_preferences", {
        user_id: {
          type: Sequelize.UUID,
          primaryKey: true,
          allowNull: false,
          references: { model: "endusers", key: "id" },
          onDelete: "CASCADE",
        },
        email_notifications: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        task_notifications: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        mention_notifications: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        attendance_reminders: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        daily_digest: {
          type: Sequelize.ENUM("off", "morning", "evening"),
          allowNull: false,
          defaultValue: "morning",
        },
        timezone: {
          type: Sequelize.STRING(64),
          allowNull: false,
          defaultValue: "Asia/Kolkata",
        },
        preferences_json: {
          type: Sequelize.JSON,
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
    }

    // Extend notifications.type ENUM to support comments, mentions, reminders, and digests
    if (existingTables.has("notifications")) {
      await queryInterface
        .changeColumn("notifications", "type", {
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
        })
        .catch(() => {});
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable("user_preferences");
  },
};
