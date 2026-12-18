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

    if (!existingTables.has("activity_logs")) {
      await queryInterface.createTable("activity_logs", {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
        },
        entity_type: {
          type: Sequelize.STRING(50),
          allowNull: false,
        },
        entity_id: {
          type: Sequelize.UUID,
          allowNull: false,
        },
        action: {
          type: Sequelize.STRING(60),
          allowNull: false,
        },
        actor_id: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        actor_name: {
          type: Sequelize.STRING(100),
          allowNull: true,
        },
        changes_json: {
          type: Sequelize.JSON,
          allowNull: true,
        },
        ip_address: {
          type: Sequelize.STRING(64),
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });
      await queryInterface.addIndex("activity_logs", [
        "entity_type",
        "entity_id",
        "createdAt",
      ]);
      await queryInterface.addIndex("activity_logs", ["actor_id", "createdAt"]);
    }

    if (existingTables.has("endusers")) {
      const desc = await queryInterface.describeTable("endusers");
      if (!desc.totp_secret_encrypted) {
        await queryInterface.addColumn("endusers", "totp_secret_encrypted", {
          type: Sequelize.TEXT,
          allowNull: true,
        });
      }
      if (!desc.totp_enabled) {
        await queryInterface.addColumn("endusers", "totp_enabled", {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        });
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable("activity_logs");
    await queryInterface.removeColumn("endusers", "totp_enabled").catch(() => {});
    await queryInterface
      .removeColumn("endusers", "totp_secret_encrypted")
      .catch(() => {});
  },
};
