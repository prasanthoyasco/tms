import { Sequelize } from "sequelize";
import env from "../config/env.js";

const sequelize = new Sequelize(env.DATABASE_URL, {
  dialect: "mysql",
  logging: false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

export { sequelize };
