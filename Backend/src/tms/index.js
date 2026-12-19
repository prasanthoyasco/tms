import express from "express";
import employeeRoutes from "./employee/routes/index.js";
import projectRoutes from "./project/routes/index.js";
import taskRoutes from "./task/routes/index.js";
import notificationRoutes from "./notification/routes/notification.routes.js";
import dashboardRoutes from "./dashboard/routes/dashboard.routes.js";
import fileRoutes from "./files/file.routes.js";
import eventsRoutes from "./events/events.routes.js";
import reportRoutes from "./reports/report.routes.js";
import activityRoutes from "./activity/activityLog.routes.js";
import payrollRoutes from "./payroll/routes/payroll.routes.js";

const router = express.Router();

router.use("/tms", employeeRoutes);
router.use("/tms", projectRoutes);
router.use("/tms", taskRoutes);
router.use("/tms/notifications", notificationRoutes);
router.use("/tms/dashboard", dashboardRoutes);
router.use("/tms/files", fileRoutes);
router.use("/tms/events", eventsRoutes);
router.use("/tms/reports", reportRoutes);
router.use("/tms/activity", activityRoutes);
router.use("/tms/payroll", payrollRoutes);

export default router;
