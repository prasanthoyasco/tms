import env from "../src/config/env.js";
import { sequelize } from "../src/db/index.js";
import { initializeSuperAdmin } from "../src/utils/admin_user_init.js";

async function run() {
  try {
    await sequelize.authenticate();
    await initializeSuperAdmin();
    console.log(`Seed complete (${env.NODE_ENV})`);
    process.exit(0);
  } catch (err) {
    console.error("Failed to seed Super Admin:", err.message);
    process.exit(1);
  }
}

run();
