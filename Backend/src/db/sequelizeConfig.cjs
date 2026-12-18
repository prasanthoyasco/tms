const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const baseConfig = {
  url: process.env.DATABASE_URL,
  dialect: "mysql",
  logging: false,
};

module.exports = {
  development: baseConfig,
  test: baseConfig,
  production: baseConfig,
};
