import express from "express";
import taskRoutes from "./task.routes.js";
import taskDiscussionRoutes from "./taskdiscussion.routes.js";

const router = express.Router();

router.use("/task", taskRoutes);
router.use("/discussion", taskDiscussionRoutes);

export default router;