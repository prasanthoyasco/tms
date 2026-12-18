import env, { validateProductionEnv } from "./config/env.js";
import app from "./index.js";
import { sequelize } from "./db/index.js";
import logger from "./utils/logger.js";
import notificationOutboxService from "./tms/notification/service/notificationOutbox.service.js";
import recurringTaskService from "./tms/task/service/recurringTask.service.js";
import reminderSchedulerService from "./tms/notification/service/reminderScheduler.service.js";
import eventBus from "./tms/events/eventBus.service.js";
import { initRedisPubSub, closeRedis } from "./config/redis.js";

validateProductionEnv();

let server = null;
let isShuttingDown = false;

async function start() {
  try {
    await sequelize.authenticate();
    logger.info("Database connected successfully");
    await initRedisPubSub();

    if (!env.isProduction && process.env.AUTO_SYNC === "true") {
      await sequelize.sync();
    }

    server = app.listen(env.PORT, env.HOST, () => {
      const displayHost = env.HOST === "0.0.0.0" ? "localhost" : env.HOST;
      logger.info(`Server listening on http://${displayHost}:${env.PORT}`, {
        bindHost: env.HOST,
        nodeEnv: env.NODE_ENV,
      });
      notificationOutboxService.startWorker();
      recurringTaskService.startWorker();
      reminderSchedulerService.startWorker();
    });
  } catch (err) {
    logger.error("Failed to start server", { message: err.message, stack: err.stack });
    process.exit(1);
  }
}

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info(`${signal} received: shutting down gracefully`);

  notificationOutboxService.stopWorker();
  recurringTaskService.stopWorker();
  reminderSchedulerService.stopWorker();
  eventBus.closeAll();

  const forceExitTimer = setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
  if (typeof forceExitTimer.unref === "function") {
    forceExitTimer.unref();
  }

  try {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await sequelize.close();
    await closeRedis();
    clearTimeout(forceExitTimer);
    logger.info("Shutdown complete");
    process.exit(0);
  } catch (err) {
    logger.error("Error during shutdown", { message: err.message, stack: err.stack });
    process.exit(1);
  }
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

start();
