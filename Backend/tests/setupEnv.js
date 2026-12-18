process.env.NODE_ENV = "test";
process.env.DATABASE_URL =
  process.env.DATABASE_URL || "mysql://test:test@localhost:3306/tms_test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test_jwt_secret_minimum_32_characters_long";
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  "test_refresh_secret_minimum_32_characters_long";
process.env.CORS_ORIGINS = "http://localhost:3000";
